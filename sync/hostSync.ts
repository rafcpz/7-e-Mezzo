// Publishes the dealer's snapshots to a SyncChannel and, once the room exists, listens to the phones
// watching it (bet proposals or card moves, how many are connected). It sits outside the game rules: it never
// throws, never waits for the network and never blocks a move.
import { GameState } from '../types';
import { seatedPlayers } from '../gameState';
import type { CardsState } from '../carte/hand';
import type { Denom } from '../tavolo/coinPhysics';
import type { CardDesk, CardDeskOptions } from './cardDesk';
import type { MoveKind } from './cardMove';
import { ChannelStatus, SyncChannel } from './channel';
import { turnKey } from './proposal';
import { AcceptedBet, ProposalDesk, TableNow } from './proposalDesk';
import { buildSnapshot, serializeSnapshot, type ViewBetChange } from './snapshot';
import { buildTable } from './tableView';

/** Given only to a game with the app's own cards; the desk is passed in because it loads apart. */
export interface HostCards extends Pick<CardDeskOptions, 'store' | 'challengerId' | 'ownPlayerId' | 'onRefused'> {
  CardDesk: typeof CardDesk;
  onMissing: (playerIds: string[]) => void; // the seated players with no phone
}

export type HostStatus = 'starting' | 'live' | 'offline' | 'error';

export interface HostSyncOptions {
  channel: SyncChannel;
  roomId: string;
  now?: () => number;
  throttleMs?: number;
  onStatus?: (s: HostStatus) => void;
  // Proposals are listened to only with both: `current` reads the game as it is right now
  current?: () => TableNow;
  onAccepted?: (bet: AcceptedBet) => void;
  onViewers?: (count: number | null) => void;
  cards?: HostCards; // the bets then come as moves, and proposals are not listened to
}

// What goes into a publication
type Published = TableNow & { betChange: ViewBetChange | null; cards: CardsState | null; betCents: number | null; coins: Denom[] | null };

export class HostSync {
  private readonly channel: SyncChannel;
  private readonly roomId: string;
  private readonly now: () => number;
  private readonly throttleMs: number;
  private readonly onStatus?: (s: HostStatus) => void;
  private readonly onViewers?: (count: number | null) => void;
  private readonly desk: ProposalDesk | null = null;
  private readonly cards?: HostCards;
  private cardDesk: CardDesk | null = null; // once the room is there
  private latest: Published | null = null;
  // The current turn, and the first seq from which every publication shows it
  private turn: { key: string; from: number } | null = null;
  private listening = false;
  private stops: Array<() => void> = [];
  private seq: number;
  private status: HostStatus = 'starting';
  private published: HostStatus = 'starting'; // outcome of the newest publish to settle
  private connected = true;
  private everConnected = false; // a service still connecting is not an outage
  private unwatch: (() => void) | null = null;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null; // open while a throttle window runs
  private pending: Published | null = null;
  private lastSettledSeq = -Infinity; // newest publish whose outcome already set the status

  constructor(opts: HostSyncOptions) {
    this.channel = opts.channel;
    this.roomId = opts.roomId;
    this.now = opts.now ?? Date.now;
    this.throttleMs = opts.throttleMs ?? 300;
    this.onStatus = opts.onStatus;
    this.onViewers = opts.onViewers;
    this.cards = opts.cards;
    const { current, onAccepted } = opts;
    if (current && onAccepted && !opts.cards) {
      this.desk = new ProposalDesk({
        current,
        turnRange: (now) => ({ from: this.turnFrom(now), next: this.seq }),
        // A lost answer is not an error here: the desk hears of it and sends it again
        answer: (uid, seq, result) => this.channel.answerProposal(this.roomId, uid, seq, result),
        onAccepted,
      });
    }
    this.seq = this.now();
    this.emit('starting');
    // An offline write neither succeeds nor fails, so only the connection tells the dealer
    try {
      this.unwatch = this.channel.watchConnection((s) => this.onConnection(s));
    } catch {
      // without it the status follows the publishes alone
    }
  }

  update(state: GameState, challengerId: string, betChange: ViewBetChange | null = null, cards: CardsState | null = null, betCents: number | null = null, coins: Denom[] | null = null): void {
    this.offer({ state, challengerId, betChange, cards, betCents, coins });
  }

  /** The central phone's own tap on the cards; false when nothing was done. */
  play(playerId: string, kind: MoveKind, amountCents?: number): boolean {
    return this.cardDesk?.play(playerId, kind, amountCents) ?? false;
  }

  /** The player this phone is has changed. */
  refreshCards(): void {
    this.cardDesk?.refresh();
  }

  private offer(table: Published): void {
    if (this.stopped) return;
    this.latest = table;
    try {
      this.turnFrom(table); // a queued state counts as a turn too
      if (this.timer === null) {
        this.publish(table);
        this.openWindow();
      } else {
        this.pending = table;
      }
    } catch {
      this.setPublished('error'); // building the snapshot must never reach the game
    }
  }

  stop(): void {
    this.stopped = true;
    this.pending = null;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.desk?.dispose();
    this.cardDesk?.dispose();
    for (const stop of [this.unwatch, ...this.stops]) {
      try {
        stop?.();
      } catch {
        // the others must still be stopped
      }
    }
    this.unwatch = null;
    this.stops = [];
  }

  async close(): Promise<void> {
    this.stop();
    try {
      await this.channel.closeRoom(this.roomId);
    } catch {
      // the room expires on its own; closing is best effort
    }
  }

  private openWindow(): void {
    this.timer = setTimeout(() => {
      this.timer = null;
      const next = this.pending;
      this.pending = null;
      if (this.stopped || !next) return;
      try {
        this.publish(next);
        this.openWindow();
      } catch {
        this.setPublished('error');
      }
    }, this.throttleMs);
  }

  // Publishes are not serialized: a slow or hanging one must not hold up newer states. Only the newest
  // publish to settle sets the status, so a late failure of an old one cannot hide a newer success.
  private publish(table: Published): void {
    const { state, challengerId, betChange, cards, betCents, coins } = table;
    this.turnFrom(table); // a queued state may be older than the turn the desk has already seen
    const seq = this.seq++;
    const view = cards && buildTable(cards, state.currentDealerId, challengerId, this.missing(state));
    const json = serializeSnapshot(buildSnapshot(state, challengerId, seq, this.now(), betChange, view, betCents, coins));
    const settle = (status: HostStatus) => {
      if (this.stopped || seq < this.lastSettledSeq) return;
      this.lastSettledSeq = seq;
      if (status === 'live') this.everConnected = true;
      this.setPublished(status);
    };
    try {
      this.channel.publish(this.roomId, json).then(
        () => {
          this.listen();
          settle('live');
        },
        () => settle('error'),
      );
    } catch {
      settle('error');
    }
  }

  // The key returns to an earlier value after an undo, so each one is compared with the last only
  private turnFrom({ state, challengerId }: TableNow): number {
    const key = turnKey(state, challengerId);
    if (this.turn?.key !== key) this.turn = { key, from: this.seq };
    return this.turn.from;
  }

  // Only once the room is ours: proposals and presence cannot be read before it exists
  private listen(): void {
    if (this.stopped || this.listening) return;
    this.listening = true;
    const { desk, onViewers } = this;
    if (desk) {
      this.subscribe(() =>
        this.channel.watchProposals(this.roomId, (list) => {
          if (!this.stopped) desk.receive(list);
        }),
      );
    }
    if (this.cards) this.startCards(this.cards);
    if (onViewers) {
      this.subscribe(() =>
        this.channel.watchViewers(this.roomId, (count) => {
          if (this.stopped) return;
          try {
            onViewers(count);
          } catch {
            // a faulty listener must not reach the channel
          }
        }),
      );
    }
  }

  private startCards({ CardDesk: Desk, onMissing, ...options }: HostCards): void {
    const say = () => {
      const desk = this.cardDesk;
      if (this.stopped || !desk) return;
      try {
        onMissing(desk.missing());
      } catch {
        // a faulty listener must not stop the publication
      }
      if (this.latest) this.offer(this.latest);
    };
    try {
      this.cardDesk = new Desk({ ...options, channel: this.channel, roomId: this.roomId, onChange: say });
    } catch {
      return; // publishing goes on without it
    }
    say();
    this.subscribe(() => this.channel.announceHost(this.roomId));
  }

  // No person is known to be there before the desk has started
  private missing(state: GameState): string[] {
    return this.cardDesk?.missing() ?? seatedPlayers(state.players).filter((p) => !p.bot).map((p) => p.id);
  }

  private subscribe(watch: () => () => void): void {
    try {
      this.stops.push(watch());
    } catch {
      // publishing goes on without it
    }
  }

  private onConnection(status: ChannelStatus): void {
    if (status === 'connecting') return;
    this.connected = status === 'live';
    if (this.connected) this.everConnected = true;
    this.refresh();
  }

  private setPublished(s: HostStatus): void {
    this.published = s;
    this.refresh();
  }

  private refresh(): void {
    const s = this.everConnected && !this.connected ? 'offline' : this.published;
    if (this.stopped || s === this.status) return;
    this.emit(s);
  }

  private emit(s: HostStatus): void {
    this.status = s;
    try {
      this.onStatus?.(s);
    } catch {
      // a faulty listener must not break publishing
    }
  }
}
