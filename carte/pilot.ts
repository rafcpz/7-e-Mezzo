// Moves the app's players on the phone that deals: one move at a time, after a pause, through the same
// actions as everybody. A move holds only for the table it was thought for. No React and no network.
import type { GameStore, GameStoreState } from '../gameStore';
import type { BotStyle } from './bots';
import { botView, closesBank, decide } from './botPlay';
import { cryptoInt, type RandomInt } from './deck';
import { isHandOpen } from './hand';
import { whoDecides } from './turn';

export interface BotPilotOptions {
  store: GameStore;
  challengerId: () => string; // who the next hand is dealt to
  missing: () => string[] | null; // the people with no phone; null while that is not known
  awake: () => boolean; // false while the page cannot be seen
  onChange: () => void; // `held` or `closing` is different
  random?: RandomInt;
}

export interface BotMove {
  kind: 'play' | 'deal' | 'close';
  id: string;
}

// In milliseconds. None of them looks at the cards, or a long thought would tell on its player
const PAUSES: Record<'bet' | 'card' | 'first' | 'next', readonly [number, number]> = {
  bet: [1500, 3000],
  card: [1000, 2000],
  first: [1800, 2500], // nothing to read on the table yet
  next: [3800, 4300], // the outcome is on show
};

/** What an app player has to do now, if anything. */
export function nextBotMove(
  { state, cards, bots }: Pick<GameStoreState, 'state' | 'cards' | 'bots'>,
  challengerId: string,
  missing: string[] | null,
): BotMove | null {
  if (!cards) return null;
  const styleOf = (id: string | null): BotStyle | undefined => (id === null ? undefined : bots[id]);
  if (cards.hand && isHandOpen(cards)) {
    const id = whoDecides(cards.hand)!;
    return styleOf(id) ? { kind: 'play', id } : null;
  }
  const id = state.currentDealerId;
  const style = styleOf(id);
  if (!state.roundActive || id === null || !style) return null;
  if (closesBank(state, style)) return { kind: 'close', id };
  if (!challengerId || missing === null || missing.includes(challengerId)) return null;
  return { kind: 'deal', id };
}

export class BotPilot {
  /** After «Annulla» the bank waits for a tap, so that one can go further back. */
  held = false;
  /** An app player is about to pass the bank on. */
  closing = false;
  private readonly options: BotPilotOptions;
  private readonly random: RandomInt;
  private readonly unsubscribe: () => void;
  private waiting: { key: string; timer: ReturnType<typeof setTimeout> } | null = null;
  private moves: number; // how many «Annulla» could take back

  constructor(options: BotPilotOptions) {
    this.options = options;
    this.random = options.random ?? cryptoInt;
    this.moves = options.store.getState().history.length;
    this.unsubscribe = options.store.subscribe(({ history, cards }) => {
      if (history.length < this.moves) this.held = true;
      else if (history.length > this.moves || (cards && isHandOpen(cards))) this.held = false;
      this.moves = history.length;
      this.refresh();
    });
    this.refresh();
  }

  /** To be called when something it cannot see has changed: who is next, who is missing, the page. */
  refresh(): void {
    const { move, key } = this.now();
    if (this.waiting?.key !== key) {
      this.stop();
      if (move && this.options.awake()) {
        this.waiting = { key, timer: setTimeout(() => this.go(key), this.pause(move)) };
      }
    } else if (!this.options.awake()) this.stop();
    const closing = move?.kind === 'close';
    if (closing !== this.closing || this.said !== this.held) {
      this.closing = closing;
      this.said = this.held;
      this.options.onChange();
    }
  }

  dispose(): void {
    this.unsubscribe();
    this.stop();
  }

  private said = false; // `held` as last told

  private now(): { move: BotMove | null; key: string } {
    const { store, challengerId, missing } = this.options;
    const s = store.getState();
    const challenger = challengerId();
    const next = nextBotMove(s, challenger, missing());
    const move = this.held && next?.kind !== 'play' ? null : next;
    return { move, key: move ? `${move.kind}:${move.id}:${s.cards!.step}:${challenger}` : '' };
  }

  private pause({ kind }: BotMove): number {
    const { cards } = this.options.store.getState();
    const [from, to] = PAUSES[kind === 'play' ? (cards!.hand!.phase === 'bet' ? 'bet' : 'card') : cards!.hand ? 'next' : 'first'];
    return from + this.random(to - from);
  }

  private stop(): void {
    if (this.waiting) clearTimeout(this.waiting.timer);
    this.waiting = null;
  }

  private go(key: string): void {
    this.waiting = null;
    const { move, key: current } = this.now();
    if (!move || key !== current || !this.options.awake()) return this.refresh();
    const s = this.options.store.getState();
    if (move.kind === 'close') s.closeBank();
    else if (move.kind === 'deal') s.dealCards(this.options.challengerId());
    else {
      const view = botView(s.state, s.cards!, move.id)!;
      // The table never stops on a choice that is refused: the smallest bet, or no more cards, always holds
      if (!s.playCard(move.id, decide(view, s.bots[move.id], this.random))) {
        s.playCard(move.id, view.table.phase === 'bet' ? { kind: 'bet', cents: view.minCents } : { kind: 'stand' });
      }
    }
  }
}
