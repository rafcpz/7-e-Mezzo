import { expect, it, vi } from 'vitest';
import { createGameState, DEFAULT_RULES } from '../gameState';
import { createGameStore } from '../gameStore';
import { computeStats } from '../stats';
import { buildSnapshot, parseSnapshot, serializeSnapshot } from './snapshot';
import { eveningOf } from './viewStats';
import { waitingText } from './waitingText';

const game = () => {
  let n = 0;
  const state = createGameState(['Anna', 'Bruno', 'Carla'], 0.2, { ...DEFAULT_RULES, giriPerDealer: 2 }, () => `p${++n}`);
  return createGameStore({ version: 1, state, history: [] }, { save: vi.fn() }).getState;
};
const sent = (g: ReturnType<typeof game>) => {
  const parsed = parseSnapshot(serializeSnapshot(buildSnapshot(g().state, '', 1, 0)));
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.snapshot;
};

it('the phones read the same numbers as the table, and that the game is over', () => {
  const g = game();
  expect(eveningOf(sent(g))).toBeNull(); // nothing has happened yet
  g().collectAntes();
  g().playHand('p2', 0.6, 'player');
  g().collectAntes();
  g().closeBank();
  expect(sent(g).ended).toBeUndefined();
  g().collectAntes();
  g().closeBank();
  const snapshot = sent(g);
  expect(snapshot.ended).toBe(true);
  expect(waitingText(snapshot, 'p1')).toEqual({ title: 'Partita finita', note: '' });
  expect(eveningOf(snapshot)).toEqual({ ...computeStats(g().state), lastBank: null });
  g().collectAntes();
  expect(sent(g).ended).toBeUndefined();
});

it('malformed numbers are left out, and the rest still shows', () => {
  const g = game();
  g().collectAntes();
  const good = JSON.parse(serializeSnapshot(buildSnapshot(g().state, '', 1, 0)));
  for (const stats of ['x', { players: 1 }, { players: [{ id: 'p1', sbancati: -1 }], biggestWin: null }, { players: [], biggestWin: { playerId: 'p1', amount: 'x', kind: 'hand' } }]) {
    const parsed = parseSnapshot(JSON.stringify({ ...good, stats, ended: true }));
    expect(parsed.ok && parsed.snapshot.stats).toBeUndefined();
    expect(parsed.ok && parsed.snapshot.ended).toBeUndefined();
    expect(parsed.ok && eveningOf(parsed.snapshot)).toBeNull();
  }
});
