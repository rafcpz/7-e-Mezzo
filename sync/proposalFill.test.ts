import { describe, expect, it } from 'vitest';
import { FILL_AGAIN_MS, holdsAmount, proposalFill, type Fill } from './proposalFill';

const bet = { amountCents: 40, turn: 'T' };
// An earlier proposal of this turn wrote 0,20 at 10 000
const last: Fill = { turn: 'T', amountCents: 20, at: 10_000 };
const later = last.at + FILL_AGAIN_MS;

describe('proposalFill', () => {
  it('fills an empty field', () => {
    expect(proposalFill('', bet, null, 10_000)).toBe('fill');
    expect(proposalFill('  ', bet, null, 10_000)).toBe('fill');
  });

  it('leaves a field that already holds the proposed amount, however it is written', () => {
    for (const field of ['0,40', '0.4', ',40', ' 0,40 ']) {
      expect(proposalFill(field, bet, null, 10_000), field).toBe('keep');
      expect(proposalFill(field, bet, last, last.at + 1), field).toBe('keep');
    }
  });

  it("never overwrites the dealer's own amount", () => {
    // Nothing was proposed before, or the dealer changed what a proposal had written
    expect(proposalFill('0,20', bet, null, 10_000)).toBe('offer');
    expect(proposalFill('0,60', bet, last, later + 60_000)).toBe('offer');
    // Half typed
    expect(proposalFill('0', bet, null, 10_000)).toBe('offer');
    expect(proposalFill(',', bet, last, later)).toBe('offer');
  });

  it('replaces the amount of an earlier proposal only after a while', () => {
    expect(FILL_AGAIN_MS).toBe(3000);
    expect(proposalFill('0,20', bet, last, last.at)).toBe('offer');
    expect(proposalFill('0,20', bet, last, later - 1)).toBe('offer');
    expect(proposalFill('0,20', bet, last, later)).toBe('fill');
  });

  it('does not fill a field the dealer has just cleared of a proposed amount', () => {
    expect(proposalFill('', bet, last, later - 1)).toBe('offer');
    expect(proposalFill('', bet, last, later)).toBe('fill');
  });

  it('writes nothing while the dealer is changing the bet, not even in an empty field', () => {
    expect(proposalFill('', bet, null, 10_000, true)).toBe('offer');
    expect(proposalFill('0,20', bet, last, later, true)).toBe('offer');
    expect(proposalFill('0,40', bet, last, later, true)).toBe('keep');
  });

  it('takes no notice of what was written in another turn', () => {
    const old = { ...last, turn: 'S' };
    expect(proposalFill('', bet, old, old.at + 1)).toBe('fill');
    expect(proposalFill('0,20', bet, old, later)).toBe('offer'); // so this is the dealer's own
  });
});

describe('holdsAmount', () => {
  it('compares to the cent', () => {
    expect(holdsAmount('0,29', 29)).toBe(true);
    expect(holdsAmount('1.15', 115)).toBe(true);
    expect(holdsAmount('', 0)).toBe(false);
    expect(holdsAmount('0,30', 29)).toBe(false);
  });
});
