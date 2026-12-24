import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANSWER_RETRY_MS, ProposalDesk, type AcceptedBet } from './proposalDesk';
import { Proposal, ProposalResult, SEQ_SPAN, turnKey } from './proposal';
import { createGameStore } from '../gameStore';
import { createGameState, DEFAULT_RULES } from '../gameState';

// A real game at its first hand. `turn` is what HostSync would say: snapshots `from`..`next - 1`
// show the current turn (the tests of HostSync check how those numbers follow the game).
// Bets up to the whole pot from the first giro: the limit has its own tests
const ANY_BET = { ...DEFAULT_RULES, allowAllInFirstGiro: true };

function setup(names = ['Carla', 'Anna', 'Bruno']) {
  let n = 0;
  const initial = createGameState(names, 0.2, ANY_BET, () => `p${++n}`); // p1 deals
  const store = createGameStore(
    { version: 1, state: initial, history: [] },
    { save: () => {}, newId: () => `l${++n}`, now: () => 1 },
  );
  const table = {
    store,
    challengerId: store.getState().collectAntes(),
    turn: { from: 5, next: 8 },
    answer: vi.fn<(uid: string, seq: number, result: ProposalResult) => void | Promise<void>>(),
    onAccepted: vi.fn<(bet: AcceptedBet) => void>(),
  };
  const desk = new ProposalDesk({
    current: () => ({ state: store.getState().state, challengerId: table.challengerId }),
    turnRange: () => table.turn,
    answer: table.answer,
    onAccepted: table.onAccepted,
  });
  let clock = 0;
  /** A proposal made on snapshot `on`; each one is written later than the one before. */
  const proposal = (uid: string, amountCents: number, more: Partial<Proposal> & { on?: number } = {}): Proposal => {
    const { on = table.turn.from, ...fields } = more;
    clock += 10;
    return { uid, playerId: table.challengerId, amountCents, seq: on * SEQ_SPAN, at: clock, ...fields };
  };
  return { ...table, table, desk, proposal };
}

describe('ProposalDesk', () => {
  it("accepts the challenger's bet and never touches the game", () => {
    const { store, table, desk, proposal, answer, onAccepted } = setup();
    const before = store.getState();
    const p = proposal('phone', 40);
    desk.receive([p]);
    expect(onAccepted.mock.calls).toEqual([
      [{ playerId: 'p2', name: 'Anna', amountCents: 40, turn: turnKey(before.state, table.challengerId) }],
    ]);
    expect(answer.mock.calls).toEqual([['phone', p.seq, 'accepted']]);
    expect(onAccepted.mock.invocationCallOrder[0]).toBeLessThan(answer.mock.invocationCallOrder[0]);
    expect(store.getState().state).toBe(before.state);
    expect(store.getState().history).toBe(before.history);
  });

  it('refuses a proposal built on a snapshot from before the turn', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    const old = proposal('phone', 40, { on: 4 });
    desk.receive([old]);
    expect(answer.mock.calls).toEqual([['phone', old.seq, 'rejected']]);
    expect(onAccepted).not.toHaveBeenCalled();
  });

  // Another tab of the dealer may have published that snapshot: refusing would undo its answer
  it('leaves unanswered a proposal whose snapshot it has not published, however large its seq', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    desk.receive([proposal('forger', 40, { on: 8 })]); // the snapshot the next publication will get
    desk.receive([proposal('other', 40, { seq: Number.MAX_SAFE_INTEGER })]);
    desk.receive([proposal('third', 40, { on: 8, playerId: 'p3' })]); // nor when it is wrong besides
    expect(answer).not.toHaveBeenCalled();
    expect(onAccepted).not.toHaveBeenCalled();
    desk.receive([proposal('phone', 40, { seq: 8 * SEQ_SPAN - 1 })]); // the last value of snapshot 7
    expect(onAccepted).toHaveBeenCalledOnce();
  });

  it('accepts nothing while the current turn has not been published yet', () => {
    const { table, desk, proposal, onAccepted } = setup();
    table.turn = { from: 8, next: 8 };
    desk.receive([proposal('phone', 40, { on: 7 }), proposal('other', 40, { on: 8 })]);
    expect(onAccepted).not.toHaveBeenCalled();
  });

  it("refuses the same player's old proposal after their hand was played", () => {
    const { store, table, desk, proposal, answer, onAccepted } = setup(['Carla', 'Anna']);
    const old = proposal('phone', 40);
    store.getState().playHand('p2', 0.2, 'dealer'); // with 2 players Anna is the challenger again
    table.turn = { from: 8, next: 9 };
    desk.receive([old]);
    expect(answer.mock.calls).toEqual([['phone', old.seq, 'rejected']]);
    expect(onAccepted).not.toHaveBeenCalled();
    desk.receive([proposal('phone', 40)]); // the same bet, on the new snapshot
    expect(onAccepted).toHaveBeenCalledOnce();
  });

  it('refuses a proposal made before an undo', () => {
    const { store, table, desk, proposal, answer, onAccepted } = setup();
    const key = () => turnKey(store.getState().state, table.challengerId);
    const old = proposal('phone', 40);
    const before = key();
    store.getState().playHand('p2', 0.2, 'dealer');
    store.getState().undo();
    expect(key()).toBe(before); // the fingerprint alone cannot tell
    table.turn = { from: 9, next: 10 };
    desk.receive([old]);
    expect(answer.mock.calls).toEqual([['phone', old.seq, 'rejected']]);
    expect(onAccepted).not.toHaveBeenCalled();
  });

  it('refuses when it is not their turn', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    desk.receive([proposal('phone', 40, { playerId: 'p3' })]);
    expect(answer.mock.calls.map((c) => c[2])).toEqual(['rejected']);
    expect(onAccepted).not.toHaveBeenCalled();
  });

  it('applies each proposal once, even if delivered again', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    const first = proposal('phone', 40);
    desk.receive([first]);
    desk.receive([first]); // the value from before the answer, still in the list
    desk.receive([{ ...first, result: 'accepted' }]);
    expect(onAccepted).toHaveBeenCalledOnce();
    // The same phone may propose again, with a higher seq; an older value coming back is ignored
    const second = proposal('phone', 60, { seq: first.seq + 1 });
    desk.receive([second]);
    desk.receive([first]);
    expect(onAccepted.mock.calls.map((c) => c[0].amountCents)).toEqual([40, 60]);
    expect(answer.mock.calls).toEqual([
      ['phone', first.seq, 'accepted'],
      ['phone', first.seq, 'accepted'], // said again for the delivery without it
      ['phone', second.seq, 'accepted'],
    ]);
  });

  it('judges anew a reloaded phone that reuses a seq', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    const first = proposal('phone', 40);
    desk.receive([first]);
    const again = proposal('phone', 60, { seq: first.seq }); // written later
    desk.receive([again]);
    expect(onAccepted.mock.calls.map((c) => c[0].amountCents)).toEqual([40, 60]);
    expect(answer.mock.calls.map((c) => c[2])).toEqual(['accepted', 'accepted']);
    desk.receive([first]); // the older one coming back is neither judged nor answered
    expect(answer).toHaveBeenCalledTimes(2);
  });

  it('judges anew a later proposal even with a lower seq', () => {
    const { desk, proposal, onAccepted } = setup();
    desk.receive([proposal('phone', 40, { seq: 5 * SEQ_SPAN + 1 })]);
    desk.receive([proposal('phone', 60, { seq: 5 * SEQ_SPAN })]);
    expect(onAccepted.mock.calls.map((c) => c[0].amountCents)).toEqual([40, 60]);
  });

  it('gives the same answer again while the proposal comes back without it, 3 times at most', () => {
    const { table, desk, proposal, answer, onAccepted } = setup();
    const good = proposal('a', 40);
    const late = proposal('b', 40, { on: 4 });
    desk.receive([good, late]);
    table.turn = { from: 8, next: 9 }; // the decision is remembered, not taken again
    for (let i = 0; i < 5; i++) desk.receive([good, late]);
    const told = (uid: string) => answer.mock.calls.filter((c) => c[0] === uid).map((c) => c[2]);
    expect(told('a')).toEqual(['accepted', 'accepted', 'accepted']);
    expect(told('b')).toEqual(['rejected', 'rejected', 'rejected']);
    expect(onAccepted).toHaveBeenCalledOnce();
  });

  it('stops answering once the answer is there', () => {
    const { desk, proposal, answer } = setup();
    const p = proposal('a', 40);
    desk.receive([p]);
    desk.receive([{ ...p, result: 'accepted' }]);
    desk.receive([{ ...p, result: 'accepted' }]);
    expect(answer).toHaveBeenCalledOnce();
  });

  it('repeats the refusal, not the old acceptance, to a phone whose bet was replaced', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    const older = proposal('a', 40);
    desk.receive([older]);
    const newer = proposal('b', 60);
    desk.receive([{ ...older, result: 'accepted' }, newer]);
    // The refusal was lost: the phone still shows the acceptance
    desk.receive([{ ...older, result: 'accepted' }, { ...newer, result: 'accepted' }]);
    expect(answer.mock.calls.filter((c) => c[0] === 'a').map((c) => c[2])).toEqual(['accepted', 'rejected', 'rejected']);
    expect(onAccepted).toHaveBeenCalledTimes(2);
  });

  it('a replaced phone is told even after its answers ran out', () => {
    const { desk, proposal, answer } = setup();
    const older = proposal('a', 40);
    for (let i = 0; i < 4; i++) desk.receive([older]);
    desk.receive([older, proposal('b', 60)]);
    desk.receive([older]);
    // The refusal is a new answer: it is repeated too while the list comes without it
    expect(answer.mock.calls.filter((c) => c[0] === 'a').map((c) => c[2])).toEqual([
      'accepted', 'accepted', 'accepted', 'rejected', 'rejected',
    ]);
  });

  it('ignores proposals that already have a result', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    desk.receive([]); // the list it starts from
    desk.receive([proposal('a', 40, { result: 'accepted' }), proposal('b', 40, { result: 'rejected' })]);
    expect(onAccepted).not.toHaveBeenCalled();
    expect(answer).not.toHaveBeenCalled();
  });

  // The page was reloaded: its bet field is empty, whatever the phone was told before
  it('takes back what an earlier page accepted, as found in its first list', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    const accepted = proposal('a', 40, { result: 'accepted' });
    const refused = proposal('b', 40, { result: 'rejected' });
    desk.receive([accepted, refused]);
    expect(answer.mock.calls).toEqual([['a', accepted.seq, 'rejected']]);
    expect(onAccepted).not.toHaveBeenCalled();
    desk.receive([{ ...accepted, result: 'rejected' }, refused]);
    expect(answer).toHaveBeenCalledOnce();
    // The phone may propose again, as ever
    desk.receive([proposal('a', 60, { seq: accepted.seq + 1 })]);
    expect(onAccepted).toHaveBeenCalledOnce();
  });

  it('the newest of two phones wins and the older one is told it was replaced', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    const older = proposal('a', 40);
    desk.receive([older]);
    const newer = proposal('b', 60);
    desk.receive([{ ...older, result: 'accepted' }, newer]);
    expect(onAccepted.mock.calls.map((c) => c[0].amountCents)).toEqual([40, 60]);
    expect(answer.mock.calls).toEqual([
      ['a', older.seq, 'accepted'],
      ['b', newer.seq, 'accepted'],
      ['a', older.seq, 'rejected'],
    ]);
  });

  it('a second proposal from the same phone replaces the first without a refusal', () => {
    const { desk, proposal, answer } = setup();
    desk.receive([proposal('a', 40)]);
    desk.receive([proposal('a', 60, { seq: 5 * SEQ_SPAN + 1 })]);
    expect(answer.mock.calls.map((c) => c[2])).toEqual(['accepted', 'accepted']);
  });

  it("does not take back another phone's accepted bet once the turn has changed", () => {
    const { store, table, desk, proposal, answer } = setup();
    desk.receive([proposal('a', 40)]);
    store.getState().playHand('p2', 0.4, 'dealer');
    table.challengerId = 'p3';
    table.turn = { from: 8, next: 9 };
    desk.receive([proposal('b', 40)]);
    expect(answer.mock.calls.map((c) => [c[0], c[2]])).toEqual([['a', 'accepted'], ['b', 'accepted']]);
  });

  it('a turn that looks the same but started later is another turn', () => {
    const { store, table, desk, proposal, answer } = setup();
    desk.receive([proposal('a', 40)]);
    store.getState().playHand('p2', 0.4, 'dealer');
    store.getState().undo(); // same fingerprint as when 'a' was accepted
    table.turn = { from: 9, next: 10 };
    desk.receive([proposal('b', 60)]);
    expect(answer.mock.calls.map((c) => [c[0], c[2]])).toEqual([['a', 'accepted'], ['b', 'accepted']]);
  });

  it('a proposal older than the applied one is refused', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    const older = proposal('a', 40);
    const newer = proposal('b', 60);
    desk.receive([newer]);
    desk.receive([{ ...newer, result: 'accepted' }, older]);
    expect(onAccepted.mock.calls.map((c) => c[0].amountCents)).toEqual([60]);
    expect(answer.mock.calls).toEqual([
      ['b', newer.seq, 'accepted'],
      ['a', older.seq, 'rejected'],
    ]);
  });

  it('a delivery in the wrong order is applied by time', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    const older = proposal('a', 40);
    const newer = proposal('b', 60);
    desk.receive([newer, older]);
    expect(onAccepted.mock.calls.map((c) => c[0].amountCents)).toEqual([40, 60]);
    expect(answer.mock.calls).toEqual([
      ['a', older.seq, 'accepted'],
      ['b', newer.seq, 'accepted'],
      ['a', older.seq, 'rejected'],
    ]);
  });

  it('does not look at the table for entries it has already judged', () => {
    const current = vi.fn(() => {
      throw new Error('not needed');
    });
    const desk = new ProposalDesk({ current, turnRange: () => ({ from: 0, next: 0 }), answer: () => {}, onAccepted: () => {} });
    desk.receive([{ uid: 'a', playerId: 'p1', amountCents: 20, seq: 1, at: 1, result: 'rejected' }]);
    expect(current).not.toHaveBeenCalled();
    // A proposal whose judging failed has no answer to repeat
    const failed = { uid: 'b', playerId: 'p1', amountCents: 20, seq: 1, at: 1 };
    desk.receive([failed]);
    desk.receive([failed]);
    expect(current).toHaveBeenCalledOnce();
  });

  it('never throws, and one failing callback does not stop the other proposals', () => {
    const { desk, proposal, answer, onAccepted } = setup();
    onAccepted.mockImplementationOnce(() => {
      throw new Error('interface');
    });
    answer.mockImplementationOnce(() => {
      throw new Error('channel');
    });
    const list = [proposal('a', 30), proposal('b', 40), proposal('c', 60)];
    expect(() => desk.receive(list)).not.toThrow();
    expect(onAccepted).toHaveBeenCalledTimes(3);
    expect(answer.mock.calls.map((c) => c[0])).toContain('c');
  });
});

describe('ProposalDesk, answers the channel writes', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const refused = () => Promise.reject(new Error('disconnect'));
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  const told = (answer: ReturnType<typeof setup>['answer']) => answer.mock.calls.map((c) => [c[0], c[2]]);

  it('does not send an answer again while it is in flight', () => {
    const { desk, proposal, answer } = setup();
    answer.mockReturnValue(new Promise<void>(() => {}));
    const p = proposal('a', 40);
    for (let i = 0; i < 5; i++) desk.receive([p]);
    expect(answer).toHaveBeenCalledOnce();
  });

  it('sends a refused write again after a growing delay, three times in all', async () => {
    const { desk, proposal, answer } = setup();
    answer.mockImplementation(refused);
    const p = proposal('a', 40);
    desk.receive([p]);
    await pass(ANSWER_RETRY_MS - 1);
    desk.receive([p]); // a delivery does not jump the delay
    expect(answer).toHaveBeenCalledTimes(1);
    await pass(1);
    expect(answer).toHaveBeenCalledTimes(2);
    await pass(2 * ANSWER_RETRY_MS - 1);
    expect(answer).toHaveBeenCalledTimes(2);
    await pass(1);
    expect(answer).toHaveBeenCalledTimes(3);
    await pass(60_000);
    desk.receive([p]);
    expect(told(answer)).toEqual(Array(3).fill(['a', 'accepted']));
  });

  it("the echoes of the channel's own writes do not use up the attempts", async () => {
    const { desk, proposal, answer } = setup();
    const p = proposal('a', 40);
    // As a channel may do: its own write reaches its listener before it turns out to have failed
    answer.mockImplementation(() => {
      desk.receive([p]);
      return refused();
    });
    desk.receive([p]);
    expect(answer).toHaveBeenCalledTimes(1);
    await pass(ANSWER_RETRY_MS);
    expect(answer).toHaveBeenCalledTimes(2);
  });

  it('a changed answer is sent at once, and the retry of the old one is dropped', async () => {
    const { desk, proposal, answer } = setup();
    const older = proposal('a', 40);
    answer.mockImplementationOnce(refused);
    desk.receive([older]);
    await pass(0);
    desk.receive([older, proposal('b', 60)]); // 'a' has been replaced
    expect(told(answer)).toEqual([['a', 'accepted'], ['b', 'accepted'], ['a', 'rejected']]);
    await pass(60_000);
    expect(answer).toHaveBeenCalledTimes(3);
  });

  it('dispose clears the retries, also of answers refused afterwards', async () => {
    const { desk, proposal, answer } = setup();
    answer.mockImplementation(refused);
    desk.receive([proposal('a', 40)]);
    await pass(0);
    let fail: (error: Error) => void = () => {};
    answer.mockImplementationOnce(() => new Promise<void>((_ok, no) => (fail = no)));
    desk.receive([proposal('a', 60, { seq: 5 * SEQ_SPAN + 1 })]);
    desk.dispose();
    fail(new Error('disconnect'));
    await pass(60_000);
    expect(answer).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});
