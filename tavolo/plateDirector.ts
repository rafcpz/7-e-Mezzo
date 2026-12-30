// Turns the game log into coin flights. It listens to the game from outside React: each new log
// entry becomes a group of flights, groups run one after another, and anything that is not a
// plain "log grew" (undo, a loaded game) just snaps the plate to the pot. The game never waits for it.
import type { GameLog } from '../types';
import type { CoinPlateHandle } from './CoinPlate';
import { CoinWorld, areWorth, toCoins, type Denom } from './coinPhysics';

export type PlateStep = { kind: 'in' | 'out'; playerId: string; cents: number };

/** Coin flights for the entries added since `prev`, one group per entry, oldest first; 'sync' when the log did not just grow (undo, load). */
export function flightsSince(prev: GameLog[], next: GameLog[]): PlateStep[][] | 'sync' {
  if (next.length < prev.length) return 'sync';
  if (prev.length > 0 && next[next.length - prev.length].id !== prev[0].id) return 'sync';
  const groups: PlateStep[][] = [];
  for (const entry of next.slice(0, next.length - prev.length).reverse()) {
    const steps: PlateStep[] = [];
    for (const m of entry.movements ?? []) {
      const cents = Math.round(Math.abs(m.amount) * 100);
      if (cents > 0) steps.push({ kind: m.amount < 0 ? 'in' : 'out', playerId: m.playerId, cents });
    }
    if (steps.length) groups.push(steps);
  }
  return groups;
}

/**
 * The coins and notes in the plate once these flights are over, biggest first: the plate's own changes, worked
 * out at once and without drawing. The other phones are told them, so that all show the same pieces.
 */
export function nextPieces(now: Denom[], flights: PlateStep[][] | 'sync', potCents: number): Denom[] {
  const world = new CoinWorld(() => .5); // where they lie does not matter here
  world.place(now);
  for (const { kind, cents } of flights === 'sync' ? [] : flights.flat()) {
    if (kind === 'in') { world.place(toCoins(cents)); world.compact(); }
    else world.remove(world.takeFromPile(Math.min(cents, world.pileCents())));
  }
  world.syncTo(potCents);
  return world.pile().map(c => c.d).sort((a, b) => b - a);
}

/** `pieces`: what another phone's plate holds (the watch page); without them the director works them out. */
export interface DirectedGame { logs: GameLog[]; pot: number; pieces?: Denom[] }

const told = ({ pieces, pot }: DirectedGame) => (pieces && areWorth(pieces, Math.round(pot * 100)) ? pieces : null);

export interface DirectorHooks {
  cardFor(playerId: string): Element | null;
  reveal?(playerId: string): Promise<void>;          // scroll the card into view before coins fly to it
  celebrate?(playerId: string, cents: number): void; // pulse + "+0,50 €" floater when coins arrive
  stagger?: number;                                  // ms between coins of one entry, default 110
}

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export class PlateDirector {
  private logs: GameLog[] = [];
  private potCents = 0;
  /** What the plate holds, or will when everything has landed. */
  pieces: Denom[] = [];
  private queue: PlateStep[][] = [];
  private gen = 0;          // bumped by every sync: a runner of an older generation stops touching the plate
  private running = false;
  private disposed = false;
  private waiters: (() => void)[] = [];

  constructor(private plate: CoinPlateHandle, private hooks: DirectorHooks) {}

  start(game: DirectedGame): void {
    if (this.disposed) return;
    this.logs = game.logs;
    this.pieces = told(game) ?? toCoins(game.pot * 100);
    this.snap(game.pot);
  }

  update(game: DirectedGame): void {
    if (this.disposed) return;
    const flights = flightsSince(this.logs, game.logs);
    this.logs = game.logs;
    this.potCents = Math.round(game.pot * 100);
    const before = this.pieces;
    this.pieces = told(game) ?? (flights.length ? nextPieces(before, flights, this.potCents) : before);
    if (flights === 'sync') { this.snap(game.pot); return; }
    if (!flights.length) {
      // Only the pieces changed; what is flying ends on them by itself
      if (!this.running && this.pieces.join() !== before.join()) this.show();
      return;
    }
    this.queue.push(...flights);
    if (!this.running) void this.pump();
  }

  /** Resolves when nothing is queued or flying (for tests). */
  idle(): Promise<void> {
    if (!this.running) return Promise.resolve();
    return new Promise(resolve => this.waiters.push(resolve));
  }

  dispose(): void {
    this.disposed = true;
    this.gen++;
    this.queue = [];
    this.running = false;
    this.release();
  }

  // Empty the queue and abandon whatever is running: the new generation stops it at its next check
  private abandon(): void {
    this.gen++;
    this.queue = [];
    this.running = false;
  }

  // Empty the queue, abandon whatever is flying (its promise may never settle) and show the pot
  private snap(pot: number): void {
    this.potCents = Math.round(pot * 100);
    this.abandon();
    this.show();
    this.release();
  }

  private show(): void {
    this.plate.sync(this.potCents, this.pieces);
  }

  private release(): void {
    const w = this.waiters; this.waiters = [];
    w.forEach(r => r());
  }

  private async pump(): Promise<void> {
    const gen = this.gen;
    this.running = true;
    try {
      while (this.queue.length) {
        await this.runGroup(this.queue.shift()!, gen);
        if (gen !== this.gen) return;   // a sync took over: it already reset the state
      }
      this.show();   // the plate shows the pot, in the same pieces as the other phones
    } catch {
      // A failing plate or hook must not wedge the queue: take over like a snap, so the siblings of the
      // failed step and any group queued behind it stop, then show the pot again
      if (gen === this.gen) {
        this.abandon();
        try { this.show(); } catch { /* the plate is beyond help until the next move */ }
        this.release();
      }
    } finally {
      // Only the current generation owns the flags: a sync or the catch above has already reset them otherwise
      if (gen === this.gen) {
        this.running = false;
        this.release();
      }
    }
  }

  private async runGroup(steps: PlateStep[], gen: number): Promise<void> {
    const stagger = this.hooks.stagger ?? 110;
    await Promise.all(steps.map(async (s, i) => {
      if (i > 0 && stagger > 0) await wait(i * stagger);
      if (gen !== this.gen) return;
      const card = () => this.hooks.cardFor(s.playerId);
      if (s.kind === 'in') { await this.plate.throwIn(s.cents, card()); return; }
      await this.hooks.reveal?.(s.playerId);
      if (gen !== this.gen) return;
      await this.plate.takeOut(s.cents, card());
      if (gen !== this.gen) return;
      this.hooks.celebrate?.(s.playerId, s.cents);
    }));
  }
}
