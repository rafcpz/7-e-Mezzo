import { describe, it, expect, vi } from 'vitest';
import {
  isMyTurn,
  proposalMessage,
  rememberSent,
  REJECTED_SHOWN_MS,
  SILENT_AFTER_MS,
  viewerTurn,
  type SentProposal,
} from './proposalMessage';
import type { Proposal, ProposalResult } from './proposal';
import { buildSnapshot, parseSnapshot, serializeSnapshot, type ViewSnapshot } from './snapshot';
import { createGameStore, GameStore } from '../gameStore';
import { createGameState, DEFAULT_RULES } from '../gameState';

const sent: SentProposal = { seq: 5001, playerId: 'p2', amountCents: 40, turn: 'T', sentAt: 1000 };

const own = (result?: ProposalResult, seq = sent.seq): Proposal => ({
  uid: 'u1',
  playerId: 'p2',
  amountCents: 40,
  seq,
  at: 1000,
  ...(result ? { result } : {}),
});

// What the phone reads just after sending, with the turn unchanged and no answer yet
const message = (over: Partial<Parameters<typeof proposalMessage>[0]> = {}) =>
  proposalMessage({ sent, own: own(), resultAt: null, failed: false, myTurn: true, turn: 'T', now: 1000, ...over });

describe('proposalMessage', () => {
  it('says nothing before anything is sent', () => {
    expect(message({ sent: null, own: null })).toBeNull();
    // ...also when the channel still holds an earlier proposal of this phone
    expect(message({ sent: null, own: own('accepted') })).toBeNull();
  });

  it('a refused write is told, whatever else happened', () => {
    const failed = { kind: 'failed', text: 'Puntata non inviata: dilla a voce alla matta.' };
    expect(message({ failed: true, own: null })).toEqual(failed);
    expect(message({ failed: true, turn: 'U', myTurn: false, now: 99_000 })).toEqual(failed);
  });

  it('waits for the dealer', () => {
    const waiting = { kind: 'waiting', text: 'Inviata 0,40 €: aspetto la matta…' };
    expect(message()).toEqual(waiting);
    // Also before the channel has echoed the proposal back
    expect(message({ own: null })).toEqual(waiting);
    expect(message({ now: sent.sentAt + SILENT_AFTER_MS - 1 })).toEqual(waiting);
  });

  it('says to speak up when the dealer stays silent', () => {
    expect(SILENT_AFTER_MS).toBe(8000);
    expect(message({ now: sent.sentAt + SILENT_AFTER_MS })).toEqual({
      kind: 'silent',
      text: 'La matta non risponde: dilla a voce.',
    });
  });

  it('forgets an unanswered proposal once the turn has passed', () => {
    expect(message({ turn: 'U' })).toBeNull();
    expect(message({ turn: 'U', now: sent.sentAt + SILENT_AFTER_MS })).toBeNull();
  });

  it('accepted: the dealer has received it, while the turn lasts', () => {
    const accepted = { kind: 'accepted', text: 'La matta ha ricevuto la tua puntata di 0,40 €.' };
    expect(message({ own: own('accepted'), resultAt: 1200, now: 1200 })).toEqual(accepted);
    // For as long as the turn lasts, however long that is
    expect(message({ own: own('accepted'), resultAt: 1200, now: 600_000 })).toEqual(accepted);
    expect(message({ own: own('accepted'), resultAt: 1200, turn: 'U', now: 1200 })).toBeNull();
  });

  it('rejected when it is no longer my turn', () => {
    const rejected = { kind: 'rejected', text: 'Puntata di 0,40 € rifiutata: non è il tuo turno.' };
    expect(message({ own: own('rejected'), resultAt: 2000, myTurn: false, turn: 'U', now: 2000 })).toEqual(rejected);
  });

  it('rejected while it is still my turn', () => {
    const rejected = { kind: 'rejected', text: 'Puntata di 0,40 € rifiutata: riprova.' };
    expect(message({ own: own('rejected'), resultAt: 2000, now: 2000 })).toEqual(rejected);
    // My turn again, but another one: still worth a new try
    expect(message({ own: own('rejected'), resultAt: 2000, turn: 'U', now: 2000 })).toEqual(rejected);
    // The answer has arrived but its time has not been noted yet
    expect(message({ own: own('rejected'), resultAt: null, now: 2000 })).toEqual(rejected);
  });

  it('a refusal is shown for a while only', () => {
    expect(REJECTED_SHOWN_MS).toBe(10000);
    const at = 2000;
    expect(message({ own: own('rejected'), resultAt: at, now: at + REJECTED_SHOWN_MS - 1 })?.kind).toBe('rejected');
    expect(message({ own: own('rejected'), resultAt: at, now: at + REJECTED_SHOWN_MS })).toBeNull();
  });

  it('an answer to an older proposal is not shown', () => {
    expect(message({ own: own('rejected', sent.seq - 1), resultAt: 1000 })?.kind).toBe('waiting');
    expect(message({ own: own('accepted', sent.seq - 1), resultAt: 1000 })?.kind).toBe('waiting');
  });
});

describe('proposalMessage, when the dealer changes the bet', () => {
  const change = { playerId: 'p2', proposedCents: 40, amountCents: 30 };
  const changed = { kind: 'changed', text: 'La matta ha cambiato la tua puntata: 0,30 €.' };

  it('tells the phone that proposed it, whether or not the answer has arrived', () => {
    expect(message({ change })).toEqual(changed);
    expect(message({ change, own: own('accepted'), resultAt: 1200, now: 99_000 })).toEqual(changed);
  });

  it('only while the turn lasts, and only about what this phone last sent', () => {
    expect(message({ change, turn: 'U' })).toBeNull();
    expect(message({ change: { ...change, proposedCents: 60 } })?.kind).toBe('waiting');
    expect(message({ change: { ...change, playerId: 'p3' } })?.kind).toBe('waiting');
    expect(message({ change, sent: null, own: null })).toBeNull();
  });

  it('a refusal or a failed write comes first', () => {
    expect(message({ change, own: own('rejected'), resultAt: 2000, now: 2000 })?.kind).toBe('rejected');
    expect(message({ change, failed: true })?.kind).toBe('failed');
  });
});

describe('rememberSent', () => {
  it('notes that the dealer accepted', () => {
    expect(rememberSent(sent, own('accepted'), 'T')).toEqual({ ...sent, accepted: true });
    expect(rememberSent(sent, own(), 'T')).toBe(sent);
    expect(rememberSent(sent, own('rejected'), 'T')).toBe(sent);
    expect(rememberSent(sent, null, 'T')).toBe(sent);
    expect(rememberSent(sent, own('accepted', sent.seq - 1), 'T')).toBe(sent); // an older proposal's answer
  });

  it('forgets an accepted bet once its turn has passed', () => {
    const accepted = rememberSent(sent, own('accepted'), 'T')!;
    expect(rememberSent(accepted, own('accepted'), 'T')).toBe(accepted);
    // Also when the dealer's page, reloaded, takes the acceptance back in the meantime
    expect(rememberSent(accepted, own('rejected'), 'U')).toBeNull();
    // The turn marked as gone for good (it may have come back with an undo)
    expect(rememberSent({ ...accepted, turn: '' }, own('rejected'), 'T')).toBeNull();
    // Accepted and passed, both at once (the phone was away)
    expect(rememberSent({ ...sent, turn: '' }, own('accepted'), 'T')).toBeNull();
  });

  it('keeps a bet that was never accepted, so a late refusal is still told', () => {
    const passed = { ...sent, turn: '' };
    expect(rememberSent(passed, own(), 'U')).toBe(passed);
    expect(rememberSent(passed, own('rejected'), 'U')).toBe(passed);
  });
});

// Imposta 0,20; ids p1, p2, p3 in table order, p1 deals first
const setup = (): GameStore => {
  let n = 0;
  let k = 0;
  const state = createGameState(['Anna', 'Bruno', 'Carla'], 0.2, DEFAULT_RULES, () => `p${++n}`);
  return createGameStore({ version: 1, state, history: [] }, { save: vi.fn(), newId: () => `id${++k}`, now: () => 1000 + k });
};

const look = (store: GameStore, challengerId: string, seq = 1): ViewSnapshot =>
  buildSnapshot(store.getState().state, challengerId, seq, 1000);

describe('viewerTurn', () => {
  it('viewerTurn changes when a hand is played, on undo and on a challenger change', () => {
    const store = setup();
    store.getState().collectAntes();
    const before = viewerTurn(look(store, 'p2'));

    expect(store.getState().playHand('p2', 0.2, 'dealer').ok).toBe(true);
    const after = viewerTurn(look(store, 'p3'));
    expect(after).not.toBe(before);
    // ...also when the same player is up again
    expect(viewerTurn(look(store, 'p2'))).not.toBe(before);

    store.getState().undo();
    const undone = viewerTurn(look(store, 'p2'));
    expect(undone).not.toBe(after);
    expect(undone).toBe(before); // the same key comes back: callers compare one snapshot with the next

    expect(viewerTurn(look(store, 'p3'))).not.toBe(before);
    expect(viewerTurn(look(store, ''))).not.toBe(before);
  });

  it('a lost «Banco senza pagare» leaves the turn as it was', () => {
    const store = setup();
    store.setState({ state: { ...store.getState().state, rules: { ...store.getState().state.rules, freeBank: true } } });
    store.getState().collectAntes();
    const seen = () => {
      const parsed = parseSnapshot(serializeSnapshot(look(store, 'p2')));
      if (!parsed.ok) throw new Error(parsed.reason);
      return viewerTurn(parsed.snapshot);
    };
    const before = seen();
    expect(store.getState().freeBank('p3', 'dealer')).toBe(true);
    expect(seen()).toBe(before);
    expect(store.getState().playHand('p2', 0.2, 'dealer').ok).toBe(true);
    expect(seen()).not.toBe(before);
  });

  it('is not changed by a new publication of the same turn', () => {
    const store = setup();
    store.getState().collectAntes();
    expect(viewerTurn(look(store, 'p2', 7))).toBe(viewerTurn(look(store, 'p2', 8)));
  });
});

describe('isMyTurn', () => {
  it('is the selected challenger, while they can still play', () => {
    const store = setup();
    expect(isMyTurn(look(store, 'p2'), 'p2')).toBe(false); // the antes are not in yet
    store.getState().collectAntes();
    const snapshot = look(store, 'p2');
    expect(isMyTurn(snapshot, 'p2')).toBe(true);
    expect(isMyTurn(snapshot, 'p3')).toBe(false);
    expect(isMyTurn(look(store, 'p1'), 'p1')).toBe(false); // the dealer
    expect(isMyTurn(snapshot, 'nobody')).toBe(false);

    store.getState().playHand('p2', 0.2, 'dealer');
    expect(isMyTurn(look(store, 'p2'), 'p2')).toBe(false); // already played in this giro

    const away = look(store, 'p3');
    away.players = away.players.map(p => (p.id === 'p3' ? { ...p, away: true } : p));
    expect(isMyTurn(away, 'p3')).toBe(false);
  });
});
