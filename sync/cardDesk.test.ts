import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGameState, DEFAULT_RULES } from '../gameState';
import { createGameStore } from '../gameStore';
import { newCards } from '../carte/hand';
import { FULL_DECK, type Card } from '../carte/deck';
import type { GameRules, SavedGame } from '../types';
import { CARD_RETRY_MS, CardDesk } from './cardDesk';
import type { PrivateCard, ReceivedMove } from './cardMove';

const PLAYERS = ['Anna', 'Bruno', 'Carla']; // p1 deals first
const DEALT: Card[] = ['coppe-2', 'spade-3', 'bastoni-1', 'coppe-10', 'spade-10', 'bastoni-6', 'coppe-4', 'spade-1'];

function make({ own = null as string | null, holders = { p1: 'u1', p2: 'u2', p3: 'u3' } as Record<string, string>, saved = undefined as SavedGame | undefined, bots = [] as string[], rules = {} as Partial<GameRules>, dealt = DEALT } = {}) {
  let n = 0;
  const cards = { ...newCards(() => 0), deck: [...dealt, ...FULL_DECK.filter((c) => !dealt.includes(c))] };
  const initial = saved ?? { version: 1 as const, state: createGameState(PLAYERS.map((name) => ({ name, bot: bots.includes(name) })), 0.2, { ...DEFAULT_RULES, allowAllInFirstGiro: true, ...rules }, () => `p${++n}`), history: [], cards };
  let last: SavedGame = initial;
  let k = 0;
  const store = createGameStore(initial, { save: (g) => { last = g; }, newId: () => `h${++k}` });
  if (!saved) store.getState().collectAntes();
  const stored = new Map<string, PrivateCard>();
  const net = { fail: false as boolean | string, hang: false };
  const answer = (done: () => void) => {
    if (net.hang) return new Promise<void>(() => {});
    if (net.fail) return Promise.reject(Object.assign(new Error('no'), { code: net.fail === true ? 'PERMISSION_DENIED' : net.fail }));
    done();
    return Promise.resolve();
  };
  let sayHolders: (h: Record<string, string>) => void = () => {};
  let sayMoves: (m: ReceivedMove[]) => void = () => {};
  const stops = { holders: 0, moves: 0 };
  const channel = {
    watchHolders: (_: string, cb: typeof sayHolders) => { sayHolders = cb; cb(holders); return () => { stops.holders++; }; },
    watchMoves: (_: string, cb: typeof sayMoves) => { sayMoves = cb; return () => { stops.moves++; }; },
    sendHand: vi.fn((_: string, uid: string, card: PrivateCard) => answer(() => stored.set(uid, card))),
    clearHand: vi.fn((_: string, uid: string) => answer(() => stored.delete(uid))),
  };
  const phone = { own, challenger: 'p2' };
  const onChange = vi.fn();
  const onRefused = vi.fn();
  const desk = new CardDesk({
    channel, roomId: 'room', store, challengerId: () => phone.challenger, ownPlayerId: () => phone.own, onChange, onRefused,
  });
  let at = 0;
  const now = () => store.getState().cards!;
  const UID: Record<string, string> = { p1: 'u1', p2: 'u2', p3: 'u3' };
  return {
    store, desk, channel, stored, net, phone, onChange, onRefused, stops, now,
    saved: () => last,
    holders: (h: Record<string, string>) => sayHolders(h),
    moves: (...list: ReceivedMove[]) => sayMoves(list),
    move: (playerId: string, kind: ReceivedMove['kind'], extra: Partial<ReceivedMove> = {}): ReceivedMove =>
      ({ uid: UID[playerId], playerId, kind, step: now().step, at: ++at, ...extra }),
  };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe('CardDesk', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('changes a burned 4 for a new card, which goes to that phone alone', async () => {
    const four = { dealt: ['coppe-4', 'spade-4', 'bastoni-6', 'coppe-5'] as Card[] };
    const t = make({ ...four, rules: { burnFours: true } });
    t.moves(t.move('p1', 'deal'));
    await flush();
    t.moves(t.move('p2', 'burn'));
    await flush();
    const handId = t.now().hand!.id;
    expect(t.stored.get('u2')).toEqual({ handId, playerId: 'p2', card: 'bastoni-6' });
    expect(t.stored.get('u1')).toEqual({ handId, playerId: 'p1', card: 'spade-4' });
    const plain = make(four);
    plain.moves(plain.move('p1', 'deal'));
    plain.moves(plain.move('p2', 'burn'));
    expect(plain.now().hand!.challenger).toEqual(['coppe-4']);
  });

  it('plays a whole hand from the moves of two phones', async () => {
    const t = make();
    t.moves(t.move('p1', 'deal'));
    expect(t.now().hand).toMatchObject({ phase: 'bet', dealerId: 'p1', challengerId: 'p2' });
    await flush();
    expect([...t.stored]).toEqual([
      ['u1', { handId: t.now().hand!.id, playerId: 'p1', card: 'spade-3' }],
      ['u2', { handId: t.now().hand!.id, playerId: 'p2', card: 'coppe-2' }],
    ]);
    t.moves(t.move('p2', 'bet', { amountCents: 40 }));
    t.moves(t.move('p2', 'card'));
    expect(t.now().hand!.challenger).toEqual(['coppe-2', 'bastoni-1']);
    t.moves(t.move('p2', 'stand'));
    t.moves(t.move('p1', 'stand')); // 3 against 3: the bank wins
    expect(t.now().hand).toMatchObject({ phase: 'done', outcome: 'dealer' });
    expect(t.store.getState().state.pot).toBe(1);
    await flush();
    expect(t.stored.size).toBe(0);
  });

  it('a move with another step, received twice, or out of turn does nothing', () => {
    const t = make();
    t.moves(t.move('p1', 'deal', { step: 7 }));
    expect(t.now().hand).toBeNull();
    t.moves(t.move('p2', 'deal'));
    t.moves(t.move('p3', 'deal'));
    expect(t.now().hand).toBeNull();
    t.moves(t.move('p1', 'deal'));
    const bet = t.move('p2', 'bet', { amountCents: 40 });
    t.moves(t.move('p3', 'bet', { amountCents: 40 }));
    t.moves(t.move('p2', 'card'));
    t.moves(t.move('p2', 'bet', { amountCents: 10 })); // below the ante
    expect(t.now().hand!.phase).toBe('bet');
    t.moves(bet);
    expect(t.now().hand!.phase).toBe('challenger');
    const card = t.move('p2', 'card');
    t.moves(card);
    t.moves(card);
    t.moves({ ...card, at: 999 }); // the same tap sent again after no answer
    expect(t.now().hand!.challenger).toHaveLength(2);
  });

  it('a move from a phone that does not hold the player is not applied, until it does', () => {
    const t = make();
    t.moves(t.move('p1', 'deal'));
    const bet = t.move('p2', 'bet', { amountCents: 40, uid: 'u9' });
    t.moves(bet);
    expect(t.now().hand!.phase).toBe('bet');
    t.holders({ p1: 'u1', p2: 'u9', p3: 'u3' }); // the list of holders came after the move
    expect(t.now().hand!.phase).toBe('challenger');
  });

  it('an old move found after a reload does nothing', () => {
    const t = make();
    t.moves(t.move('p1', 'deal'));
    t.moves(t.move('p2', 'bet', { amountCents: 40 }));
    const card = t.move('p2', 'card');
    t.moves(card);
    const again = make({ saved: t.saved() });
    again.moves(card);
    expect(again.now()).toEqual(t.now());
  });

  it('deals only when dealer and challenger have a phone, this one counts', () => {
    const t = make({ holders: { p1: 'u1' } });
    expect(t.desk.missing()).toEqual(['p2', 'p3']);
    const refused = t.move('p1', 'deal');
    t.moves(refused);
    expect(t.desk.play('p1', 'deal')).toBe(false);
    expect(t.now().hand).toBeNull();
    t.onChange.mockClear();
    t.holders({ p1: 'u1', p2: 'u2' });
    expect(t.onChange).toHaveBeenCalledTimes(1);
    expect(t.now().hand).toBeNull(); // cards never start by themselves: it takes another tap
    t.phone.challenger = 'p3';
    expect(t.desk.play('p1', 'deal')).toBe(false);
    t.phone.own = 'p3';
    expect(t.desk.missing()).toEqual([]);
    expect(t.desk.play('p3', 'deal')).toBe(true); // the central phone deals whoever holds it
    expect(t.now().hand).toMatchObject({ challengerId: 'p3' });
  });

  it('the central phone plays only for its own player', () => {
    const t = make({ own: 'p2' });
    expect(t.desk.play('p1', 'deal')).toBe(true);
    expect(t.desk.play('p1', 'stand')).toBe(false);
    expect(t.desk.play('p2', 'bet', 40)).toBe(true);
    expect(t.desk.play('p2', 'bet', 40)).toBe(false);
    expect(t.desk.play('p2', 'stand')).toBe(true);
    expect(t.desk.play('p1', 'stand')).toBe(false); // the dealer has another phone
    expect(t.now().hand!.phase).toBe('dealer');
  });

  it("never sends the central phone's own card anywhere", async () => {
    const t = make({ own: 'p2', holders: { p1: 'u1', p2: 'host', p3: 'u3' } });
    t.desk.play('p1', 'deal');
    await flush();
    expect([...t.stored.keys()]).toEqual(['u1']);
  });

  it('a player who changes phone in the middle of a hand gets the card there, and the old phone loses it', async () => {
    const t = make();
    t.desk.play('p1', 'deal');
    await flush();
    t.holders({ p1: 'u1', p3: 'u3' });
    t.holders({ p1: 'u1', p2: 'new', p3: 'u3' });
    await flush();
    expect([...t.stored.keys()].sort()).toEqual(['new', 'u1']);
    expect(t.stored.get('new')!.card).toBe('coppe-2');
  });

  it('a restart writes the cards of an open hand again', async () => {
    const t = make();
    t.desk.play('p1', 'deal');
    const again = make({ saved: t.saved() });
    await flush();
    expect(again.stored.get('u2')!.card).toBe('coppe-2');
    expect(again.channel.sendHand).toHaveBeenCalledTimes(2);
  });

  it('a hand called off takes the cards back', async () => {
    const t = make();
    t.desk.play('p1', 'deal');
    await flush();
    t.store.getState().voidHand();
    await flush();
    expect(t.stored.size).toBe(0);
  });

  it('what changes while a card is being written is put right afterwards', async () => {
    const t = make();
    t.desk.play('p1', 'deal');
    t.store.getState().voidHand(); // both writes still on their way
    t.desk.play('p1', 'deal');
    await flush();
    await flush();
    const { hand } = t.now();
    expect(t.stored.get('u2')).toEqual({ handId: hand!.id, playerId: 'p2', card: hand!.challenger[0] });
  });

  it('a refused card is said once, tried again with growing waits, and taken back when it goes', async () => {
    const t = make();
    t.net.fail = true;
    t.desk.play('p1', 'deal');
    await flush();
    expect(t.onRefused.mock.calls).toEqual([[true]]);
    const tries = () => t.channel.sendHand.mock.calls.length;
    expect(tries()).toBe(2);
    await vi.advanceTimersByTimeAsync(CARD_RETRY_MS);
    expect(tries()).toBe(4);
    await vi.advanceTimersByTimeAsync(CARD_RETRY_MS);
    expect(tries()).toBe(4);
    t.net.fail = false;
    await vi.advanceTimersByTimeAsync(CARD_RETRY_MS);
    expect(t.stored.size).toBe(2);
    expect(t.onRefused.mock.calls).toEqual([[true], [false]]);
  });

  it('a card that fails for another reason is only tried again', async () => {
    const t = make();
    t.net.fail = 'auth/network-request-failed';
    t.desk.play('p1', 'deal');
    await flush();
    expect(t.onRefused).not.toHaveBeenCalled();
    t.net.fail = false;
    await vi.advanceTimersByTimeAsync(CARD_RETRY_MS);
    expect(t.stored.size).toBe(2);
  });

  it('once disposed it writes and applies nothing', async () => {
    const t = make();
    t.net.fail = true;
    t.desk.play('p1', 'deal');
    await flush();
    t.desk.dispose();
    t.desk.dispose();
    const calls = t.channel.sendHand.mock.calls.length;
    t.moves(t.move('p2', 'bet', { amountCents: 40 }));
    expect(t.desk.play('p1', 'deal')).toBe(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(t.channel.sendHand.mock.calls.length).toBe(calls);
    expect(t.now().hand!.phase).toBe('bet');
    expect(t.stops).toEqual({ holders: 1, moves: 1 });
  });

  it('several moves in one list are applied in the order of their time', () => {
    const t = make();
    t.desk.play('p1', 'deal');
    const late = t.move('p2', 'bet', { amountCents: 60, at: 20, uid: 'u2' });
    t.moves(late, t.move('p3', 'stand', { at: 10 }));
    expect(t.now().hand!.betCents).toBe(60);
  });

  it("the app's players are there without a phone", () => {
    const t = make({ bots: ['Anna', 'Carla'], holders: {} });
    expect(t.desk.missing()).toEqual(['p2']);
    t.holders({ p2: 'u2' });
    expect(t.desk.missing()).toEqual([]);
    expect(t.desk.play('p1', 'deal')).toBe(true); // the central phone's tap, ahead of the app player
  });

  it('a phone that takes the seat of an app player gets no card, and none of its moves counts', async () => {
    const t = make({ bots: ['Bruno'] });
    t.moves(t.move('p1', 'deal'));
    await flush();
    expect([...t.stored.keys()]).toEqual(['u1']);
    t.moves(t.move('p2', 'bet', { amountCents: 40 }));
    expect(t.now().hand!.phase).toBe('bet');
    const dealer = make({ bots: ['Anna'] });
    dealer.moves(dealer.move('p1', 'deal'));
    expect(dealer.now().hand).toBeNull();
  });
});
