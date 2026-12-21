// Publishes the dealer's snapshots to a SyncChannel. It sits outside the game rules: it never throws,
// never waits for the network and never blocks a move.
import { GameState } from '../types';
import { ChannelStatus, SyncChannel } from './channel';
import { buildSnapshot, serializeSnapshot } from './snapshot';

export type HostStatus = 'starting' | 'live' | 'offline' | 'error';

export interface HostSyncOptions {
  channel: SyncChannel;
  roomId: string;
  now?: () => number;
  throttleMs?: number;
  onStatus?: (s: HostStatus) => void;
}

interface Pending {
  state: GameState;
  challengerId: string;
}

export class HostSync {
  private readonly channel: SyncChannel;
  private readonly roomId: string;
  private readonly now: () => number;
  private readonly throttleMs: number;
  private readonly onStatus?: (s: HostStatus) => void;
  private seq: number;
  private status: HostStatus = 'starting';
  private published: HostStatus = 'starting'; // outcome of the newest publish to settle
  private connected = true;
  private everConnected = false; // a service still connecting is not an outage
  private unwatch: (() => void) | null = null;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null; // open while a throttle window runs
  private pending: Pending | null = null;
  private lastSettledSeq = -Infinity; // newest publish whose outcome already set the status

  constructor(opts: HostSyncOptions) {
    this.channel = opts.channel;
    this.roomId = opts.roomId;
    this.now = opts.now ?? Date.now;
    this.throttleMs = opts.throttleMs ?? 300;
    this.onStatus = opts.onStatus;
    this.seq = this.now();
    this.emit('starting');
    // An offline write neither succeeds nor fails, so only the connection tells the dealer
    try {
      this.unwatch = this.channel.watchConnection((s) => this.onConnection(s));
    } catch {
      // without it the status follows the publishes alone
    }
  }

  update(state: GameState, challengerId: string): void {
    if (this.stopped) return;
    try {
      if (this.timer === null) {
        this.publish({ state, challengerId });
        this.openWindow();
      } else {
        this.pending = { state, challengerId };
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
    this.unwatch?.();
    this.unwatch = null;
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
  private publish({ state, challengerId }: Pending): void {
    const seq = this.seq++;
    const json = serializeSnapshot(buildSnapshot(state, challengerId, seq, this.now()));
    const settle = (status: HostStatus) => {
      if (this.stopped || seq < this.lastSettledSeq) return;
      this.lastSettledSeq = seq;
      if (status === 'live') this.everConnected = true;
      this.setPublished(status);
    };
    try {
      this.channel.publish(this.roomId, json).then(
        () => settle('live'),
        () => settle('error'),
      );
    } catch {
      settle('error');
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
