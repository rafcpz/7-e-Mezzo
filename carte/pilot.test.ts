import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeBalances } from '../balances';
import { createGameState } from '../gameState';
import { createGameStore } from '../gameStore';
import { parseSnapshot, buildSnapshot, serializeSnapshot } from '../sync/snapshot';
import { buildTable } from '../sync/tableView';
import type { GameRules, SavedGame } from '../types';
import type { BotStyle } from './bots';
import { FULL_DECK, type Card } from './deck';
import { isHandOpen, newCards } from './hand';
import { BotPilot } from './pilot';
import { cardChallengerId, whoDecides } from './turn';

const source = (seed: number) => (below: number) => { seed = (seed * 48271) % 2147483647; return seed % below; };
const RULES: GameRules = { allowAllInFirstGiro: false, giriPerDealer: 1 };

function make({ people = [] as string[], rules = RULES, seed = 7, top = [] as Card[], pilot: on = true, styles = {} as Record<string, BotStyle> } = {}) {
  let n = 0;
  const random = source(seed);
  const names = ['p1', 'p2', 'p3'];
  const state = createGameState(names.map((name) => ({ name, bot: !people.includes(name) })), 0.2, rules, () => names[n++]);
  const cards = { ...newCards(random), ...(top.length ? { deck: [...top, ...FULL_DECK.filter((c) => !top.includes(c))] } : {}) };
  const saves: SavedGame[] = [];
  let k = 0;
  const store = createGameStore({ version: 1, state, history: [], cards, bots: styles }, { save: (g) => { saves.push(g); }, newId: () => `x${++k}`, random });
  const phone = { missing: [] as string[] | null, awake: true };
  const onChange = vi.fn();
  const challenger = () => cardChallengerId(store.getState().state, store.getState().cards!, null);
  const start = () => new BotPilot({ store, challengerId: challenger, missing: () => phone.missing, awake: () => phone.awake, onChange, random });
  const pilot = on ? start() : null!;
  return { store, pilot, start, phone, saves, onChange, random, now: () => store.getState(), hand: () => store.getState().cards!.hand };
}

describe('BotPilot', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each([1, 2, 3, 4, 5, 6])('whole games come to their end, bank after bank, and no money is lost (%i)', (seed) => {
    for (const rules of [RULES, { allowAllInFirstGiro: true, giriPerDealer: null, burnFours: true }]) {
      const t = make({ people: ['p1'], rules, seed });
      let banks = 0;
      const dealers = new Set<string>();
      for (let i = 0; i < 6000 && banks < 7; i++) {
        const { state, cards } = t.now();
        dealers.add(state.currentDealerId!);
        if (!state.roundActive) { banks++; t.now().collectAntes(); }
        // The person asks for one card, then stops, and deals when it is up to them
        else if (cards!.hand && isHandOpen(cards!) && whoDecides(cards!.hand) === 'p1') {
          const { phase, challenger, dealer } = cards!.hand;
          if (phase === 'bet') t.now().playCard('p1', { kind: 'bet', cents: Math.round(Math.min(state.ante, state.pot) * 100) });
          else t.now().playCard('p1', { kind: (phase === 'dealer' ? dealer : challenger).length > 1 ? 'stand' : 'card' });
        } else if (!isHandOpen(cards!) && state.currentDealerId === 'p1') {
          if (state.gameRound > 1) t.now().closeBank();
          else t.now().dealCards(cardChallengerId(state, cards!, null));
        } else vi.advanceTimersByTime(4000);
        const after = t.now().state;
        const sum = Object.values(computeBalances(['p1', 'p2', 'p3'], after.logs)).reduce((a, b) => a + b, 0) + after.pot;
        expect(Math.abs(sum)).toBeLessThan(0.005);
      }
      expect(banks).toBe(7);
      expect(dealers.size).toBe(3);
      t.pilot.dispose();
    }
  });

  it('nothing hidden gets out during a game: neither covered cards nor characters', () => {
    const t = make({ people: ['p1'], rules: { allowAllInFirstGiro: false, giriPerDealer: null }, seed: 11 });
    t.store.subscribe(({ state, cards }) => {
      const json = serializeSnapshot(buildSnapshot(state, '', 1, 1, null, buildTable(cards!, state.currentDealerId, '', [])));
      expect(parseSnapshot(json).ok).toBe(true);
      expect(json + JSON.stringify([state, t.now().history])).not.toMatch(/prudente|equilibrato|spericolato/);
      const { hand } = cards!;
      if (hand && (hand.phase === 'bet' || hand.phase === 'challenger')) {
        expect(json).not.toContain(`"${hand.challenger[0]}"`);
        expect(json).not.toContain(`"${hand.dealer[0]}"`);
      }
    });
    t.now().collectAntes();
    t.now().closeBank(); // p2, moved by the app, has the bank
    t.now().collectAntes();
    for (let i = 0; i < 40; i++) {
      vi.advanceTimersByTime(4000);
      const { hand } = t.now().cards!;
      if (hand && whoDecides(hand) === 'p1') t.now().playCard('p1', hand.phase === 'bet' ? { kind: 'bet', cents: 20 } : { kind: 'stand' });
      if (!t.now().state.roundActive) t.now().collectAntes();
    }
    expect(t.saves.length).toBeGreaterThan(20);
  });

  it('a person at the bank deals with their own tap; the app player then takes a moment to choose', () => {
    const t = make({ people: ['p1'] });
    t.now().collectAntes();
    vi.advanceTimersByTime(60_000);
    expect(t.hand()).toBeNull();
    t.now().dealCards('p2');
    vi.advanceTimersByTime(1499);
    expect(t.hand()!.phase).toBe('bet');
    vi.advanceTimersByTime(1501);
    expect(t.hand()!.betCents).toBeGreaterThanOrEqual(20);
  });

  it('at the bank the app player deals by itself about 4 seconds after the outcome, and a tap comes first', () => {
    const t = make({ people: ['p2'], top: ['coppe-7', 'spade-7'] });
    t.now().collectAntes();
    vi.advanceTimersByTime(2500);
    expect(t.hand()).toMatchObject({ dealerId: 'p1', challengerId: 'p2', phase: 'bet' });
    vi.advanceTimersByTime(60_000);
    expect(t.hand()!.phase).toBe('bet'); // it is up to the person
    t.now().playCard('p2', { kind: 'bet', cents: 20 });
    t.now().playCard('p2', { kind: 'stand' });
    vi.advanceTimersByTime(2000);
    expect(t.hand()!.phase).toBe('done');
    const { step } = t.now().cards!;
    vi.advanceTimersByTime(1900);
    expect(t.now().cards!.step).toBe(step);
    expect(t.now().dealCards('p3')).toBe(true); // the tap; the deal that was on its way is dropped
    vi.advanceTimersByTime(1000);
    expect(t.now().cards!.step).toBe(step + 1);
  });

  it('closes the bank when the giri are over, and waits for the antes', () => {
    const t = make({ rules: RULES, seed: 3 });
    t.now().collectAntes();
    vi.advanceTimersByTime(120_000);
    expect(t.now().state).toMatchObject({ roundActive: false, pot: 0, currentDealerId: 'p2' });
  });

  it('a hidden page stands still, and goes on when it is back', () => {
    const t = make();
    t.now().collectAntes();
    t.phone.awake = false;
    t.pilot.refresh();
    vi.advanceTimersByTime(60_000);
    expect(t.hand()).toBeNull();
    t.phone.awake = true;
    t.pilot.refresh();
    vi.advanceTimersByTime(4000);
    expect(t.hand()).not.toBeNull();
  });

  it('after «Annulla», also twice, it does not deal by itself: a tap sets it going again', () => {
    const t = make({ people: ['p2'], top: ['coppe-7', 'spade-7'] });
    t.now().collectAntes();
    vi.advanceTimersByTime(2500);
    t.now().playCard('p2', { kind: 'bet', cents: 20 });
    t.now().playCard('p2', { kind: 'stand' });
    vi.advanceTimersByTime(2000);
    t.now().undo();
    expect(t.pilot.held).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(t.hand()).toBeNull();
    t.now().undo(); // the antes too
    t.now().collectAntes();
    expect(t.pilot.held).toBe(false);
    vi.advanceTimersByTime(2500);
    expect(isHandOpen(t.now().cards!)).toBe(true);
  });

  it('a hand called off is dealt again', () => {
    const t = make({ people: ['p2'] });
    t.now().collectAntes();
    vi.advanceTimersByTime(2500);
    t.now().voidHand();
    vi.advanceTimersByTime(4000);
    expect(t.hand()!.phase).toBe('bet');
  });

  it('waits for a person with no phone, who can be skipped', () => {
    const t = make({ people: ['p2'], rules: { ...RULES, giriPerDealer: 3 } });
    t.phone.missing = null;
    t.now().collectAntes();
    vi.advanceTimersByTime(60_000);
    expect(t.hand()).toBeNull(); // nobody knows yet who is there
    t.phone.missing = ['p2'];
    t.pilot.refresh();
    vi.advanceTimersByTime(60_000);
    expect(t.hand()).toBeNull();
    t.now().skipPlayer('p2');
    vi.advanceTimersByTime(4000);
    expect(t.hand()!.challengerId).toBe('p3');
  });

  it('a game reloaded in the middle of its hand goes on from there', () => {
    const t = make({ people: ['p1'] });
    t.now().collectAntes();
    t.now().dealCards('p2');
    t.pilot.dispose();
    vi.advanceTimersByTime(60_000);
    expect(t.hand()!.phase).toBe('bet');
    const again = t.start();
    vi.advanceTimersByTime(3000);
    expect(t.hand()!.phase).not.toBe('bet');
    again.dispose();
  });

  it('two at once, as in a double mount, make each move once', () => {
    const t = make({ people: ['p1'], seed: 5 });
    const other = t.start();
    t.now().collectAntes();
    t.now().dealCards('p2');
    const steps = new Set<number>();
    t.store.subscribe((s) => { expect(steps.has(s.cards!.step)).toBe(false); steps.add(s.cards!.step); });
    vi.advanceTimersByTime(20_000);
    expect(steps.size).toBeGreaterThan(1);
    other.dispose();
  });
});
