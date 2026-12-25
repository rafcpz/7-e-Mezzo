// The dealing phone's side of the cards: it applies the moves of the other phones to the store, and
// keeps each covered card where its player can read it, and nobody else. The rules are the store's. The
// app's own players are moved here (carte/pilot.ts): no phone gets their card or plays for them.
import type { GameStore } from '../gameStore';
import { seatedPlayers } from '../gameState';
import { isHandOpen } from '../carte/hand';
import type { SyncChannel } from './channel';
import type { CardMove, MoveKind, PrivateCard, ReceivedMove } from './cardMove';

export interface CardDeskOptions {
  channel: Pick<SyncChannel, 'watchHolders' | 'watchMoves' | 'sendHand' | 'clearHand'>;
  roomId: string;
  store: GameStore;
  challengerId: () => string; // who the next hand is dealt to
  ownPlayerId: () => string | null; // the player this phone is: their card is already here
  onChange: () => void; // `missing()` is different
  /** True: the database refuses the covered cards (its rules are old). False: it takes them again. */
  onRefused: (refused: boolean) => void;
}

/** Wait before writing a failed card again; it doubles at each further failure, up to a minute. */
export const CARD_RETRY_MS = 1000;
const MAX_RETRY_MS = 60_000;

// What one phone should have in its private place, and what the database is known to hold there
interface Slot {
  want: PrivateCard | null;
  have: PrivateCard | null | undefined; // undefined: a write failed, so it is not known
  busy: boolean;
  delay: number;
  retry: ReturnType<typeof setTimeout> | null;
}

const same = (a: PrivateCard | null | undefined, b: PrivateCard | null): boolean =>
  a === b || (!!a && !!b && a.handId === b.handId && a.playerId === b.playerId && a.card === b.card);

export class CardDesk {
  private readonly options: CardDeskOptions;
  private holders: Record<string, string> = {};
  private moves: ReceivedMove[] = [];
  private readonly judged = new Map<string, string>(); // the last move of each phone already dealt with
  private readonly slots = new Map<string, Slot>();
  private readonly stops: Array<() => void> = [];
  private lastMissing: string;
  private refused = false;
  private disposed = false;

  constructor(options: CardDeskOptions) {
    this.options = options;
    const { channel, roomId, store } = options;
    this.lastMissing = this.missing().join();
    this.stops.push(store.subscribe(() => this.refresh()));
    this.stops.push(
      channel.watchHolders(roomId, (holders) => {
        if (this.disposed) return;
        this.holders = holders;
        this.refresh();
        this.judge(); // a move may arrive before the news of who sent it
      }),
    );
    this.stops.push(
      channel.watchMoves(roomId, (moves) => {
        if (this.disposed) return;
        this.moves = [...moves].sort((a, b) => a.at - b.at);
        this.judge();
      }),
    );
    this.refresh();
  }

  /** The people at the table with no phone. */
  missing(): string[] {
    return seatedPlayers(this.options.store.getState().state.players)
      .map((p) => p.id)
      .filter((id) => !this.hasPhone(id));
  }

  /** The central phone's own tap: it deals for whoever has the bank, and plays for its own player. */
  play(playerId: string, kind: MoveKind, amountCents?: number): boolean {
    if (this.disposed || (kind !== 'deal' && playerId !== this.options.ownPlayerId())) return false;
    return this.apply({ playerId, kind, amountCents, step: this.step() });
  }

  /** To be called when the player this phone is changes: everything else is noticed by itself. */
  refresh(): void {
    if (this.disposed) return;
    this.sortCards();
    const missing = this.missing().join();
    if (missing === this.lastMissing) return;
    this.lastMissing = missing;
    this.options.onChange();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const stop of this.stops) {
      try {
        stop();
      } catch {
        // the others must still be stopped
      }
    }
    for (const { retry } of this.slots.values()) if (retry) clearTimeout(retry);
  }

  private hasPhone(playerId: string): boolean {
    return this.isBot(playerId) || playerId === this.options.ownPlayerId() || this.holders[playerId] !== undefined;
  }

  private isBot(playerId: string): boolean {
    return this.options.store.getState().state.players.some((p) => p.id === playerId && p.bot === true);
  }

  private step(): number {
    return this.options.store.getState().cards?.step ?? -1;
  }

  // Each move is looked at once, so that a refused one is not applied later by itself. The step alone
  // already keeps out the old ones, also those found after a reload.
  private judge(): void {
    for (const move of this.moves) {
      const key = `${move.at}:${move.step}:${move.kind}`;
      if (this.judged.get(move.uid) === key) continue;
      if (move.step === this.step() && this.holders[move.playerId] !== move.uid) continue; // not theirs, or not yet
      this.judged.set(move.uid, key);
      if (this.isBot(move.playerId)) continue;
      const { currentDealerId } = this.options.store.getState().state;
      if (move.kind !== 'deal' || move.playerId === currentDealerId) this.apply(move);
    }
  }

  private apply({ playerId, kind, amountCents, step }: CardMove): boolean {
    const { store, challengerId } = this.options;
    const { state, dealCards, playCard } = store.getState();
    if (step !== this.step()) return false;
    if (kind === 'deal') {
      const challenger = challengerId();
      if (!state.currentDealerId || !this.hasPhone(state.currentDealerId) || !this.hasPhone(challenger)) return false;
      return dealCards(challenger);
    }
    if (kind !== 'bet') return playCard(playerId, { kind });
    return amountCents !== undefined && playCard(playerId, { kind, cents: amountCents });
  }

  // The covered cards of the open hand, each for the phone that holds its player now
  private wanted(): Map<string, PrivateCard> {
    const wanted = new Map<string, PrivateCard>();
    const { cards } = this.options.store.getState();
    if (!cards?.hand || !isHandOpen(cards)) return wanted;
    const { id: handId, dealerId, challengerId, dealer, challenger, bare } = cards.hand;
    for (const [playerId, card] of [[dealerId, dealer[0]], [challengerId, challenger[0]]] as const) {
      if (bare && playerId === challengerId) continue; // nothing of theirs is covered
      const uid = this.holders[playerId];
      if (uid !== undefined && playerId !== this.options.ownPlayerId() && !this.isBot(playerId)) wanted.set(uid, { handId, playerId, card });
    }
    return wanted;
  }

  private sortCards(): void {
    const wanted = this.wanted();
    for (const uid of new Set([...wanted.keys(), ...this.slots.keys()])) {
      const slot = this.slots.get(uid) ?? { want: null, have: null, busy: false, delay: CARD_RETRY_MS, retry: null };
      this.slots.set(uid, slot);
      const want = wanted.get(uid) ?? null;
      if (same(slot.want, want)) continue;
      slot.want = want;
      if (slot.retry) clearTimeout(slot.retry); // something new to write: at once
      slot.retry = null;
      slot.delay = CARD_RETRY_MS;
      this.write(uid, slot);
    }
  }

  // One write at a time for each phone, so that the last one asked for is the last one to arrive
  private write(uid: string, slot: Slot): void {
    const { want } = slot;
    if (this.disposed || slot.busy || slot.retry || same(slot.have, want)) return;
    const { channel, roomId } = this.options;
    slot.busy = true;
    (want ? channel.sendHand(roomId, uid, want) : channel.clearHand(roomId, uid)).then(
      () => {
        slot.busy = false;
        slot.have = want;
        slot.delay = CARD_RETRY_MS;
        if (want) this.sayRefused(false);
        this.write(uid, slot);
      },
      (error: unknown) => {
        slot.busy = false;
        slot.have = undefined;
        if (this.disposed) return;
        if (want && (error as { code?: unknown } | null)?.code === 'PERMISSION_DENIED') this.sayRefused(true);
        slot.retry = setTimeout(() => {
          slot.retry = null;
          this.write(uid, slot);
        }, slot.delay);
        slot.delay = Math.min(slot.delay * 2, MAX_RETRY_MS);
      },
    );
  }

  private sayRefused(refused: boolean): void {
    if (this.disposed || this.refused === refused) return;
    this.refused = refused;
    this.options.onRefused(refused);
  }
}
