import React, { useEffect, useRef, useState } from 'react';
import { BetPad } from './BetPad';
import { formatEuro } from '../balances';
import { haptic } from '../haptics';
import { nextSeq, type Proposal, type ProposalDraft } from '../sync/proposal';
import { playTurnChime } from '../sync/turnChime';
import {
  isMyTurn,
  proposalMessage,
  rememberSent,
  REJECTED_SHOWN_MS,
  SILENT_AFTER_MS,
  viewerTurn,
  type ProposalMessage,
  type SentProposal,
} from '../sync/proposalMessage';
import type { ViewPlayer, ViewSnapshot } from '../sync/snapshot';
import type { WatchPhase } from '../sync/watchState';
import { betError, betValue, isAtLeastMinimum, minimumHint } from '../tavolo/bet';

// The watch page's "Tocca a te": the challenger builds the bet on their own phone and proposes it.
// Proposing moves no money: the dealer's phone only fills its bet field, and the dealer plays the hand.

interface Attempt {
  sent: SentProposal;
  failed: boolean;
  resultAt: number | null; // when the dealer's answer arrived
}

const TONE: Record<ProposalMessage['kind'], string> = {
  waiting: 'text-felt-text',
  silent: 'text-loss',
  accepted: 'text-win',
  changed: 'text-gold',
  rejected: 'text-loss',
  failed: 'text-loss',
};

interface Props {
  snapshot: ViewSnapshot;
  me: ViewPlayer;
  phase: WatchPhase;
  own: Proposal | null; // this phone's proposal as the channel has it
  send: (draft: ProposalDraft) => Promise<boolean>;
  chime: boolean; // ring when the turn starts
}

export const ProposalPanel: React.FC<Props> = ({ snapshot, me, phase, own, send, chime }) => {
  const turn = viewerTurn(snapshot);
  const [bet, setBet] = useState('');
  const [shownTurn, setShownTurn] = useState(turn);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [now, setNow] = useState(() => Date.now());

  if (shownTurn !== turn) {
    // Another turn: the composed bet goes, and what was sent belongs to a turn that is gone for good
    // (an undo brings the same key back, and the old message must not come back with it)
    setShownTurn(turn);
    setBet('');
    setAttempt(a => a && { ...a, failed: false, sent: { ...a.sent, turn: '' } });
  }
  if (attempt) {
    const kept = rememberSent(attempt.sent, own, turn);
    if (kept === null) setAttempt(null);
    else if (kept !== attempt.sent) setAttempt(a => a && { ...a, sent: { ...a.sent, accepted: true } });
  }

  const seq = attempt?.sent.seq;
  const result = own && own.seq === seq ? own.result : undefined;

  // The answer to the tap must be on screen: on a short phone it starts below the fold
  const outcomeRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (seq !== undefined) outcomeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [seq]);

  // The answer can change (another phone with the same name wins): each one is timed from its arrival
  useEffect(() => {
    if (result === undefined) return;
    const at = Date.now();
    setAttempt(a => a && { ...a, resultAt: at });
    setNow(at);
  }, [seq, result]);

  // One more render when the message on screen is due to change by itself
  const due = !attempt
    ? null
    : attempt.resultAt !== null
      ? attempt.resultAt + REJECTED_SHOWN_MS
      : attempt.sent.sentAt + SILENT_AFTER_MS;
  useEffect(() => {
    if (due === null) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, due - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [due]);

  const myTurn = isMyTurn(snapshot, me.id);
  const message = proposalMessage({
    sent: attempt?.sent ?? null,
    own,
    resultAt: attempt?.resultAt ?? null,
    failed: attempt?.failed ?? false,
    myTurn,
    turn,
    now,
    change: snapshot.betChange,
  });
  // News that comes on its own, without a tap: bring it on screen
  const changed = message?.kind === 'changed' ? message.text : null;
  useEffect(() => {
    if (changed) outcomeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [changed]);

  const error = betError(bet, snapshot.pot);
  const current = betValue(bet);
  const cents = Math.round(current * 100);
  // Sent, and not refused: the same bet has nothing to add. Another amount goes.
  const alreadySent =
    !!attempt && !attempt.failed && attempt.sent.turn === turn && result !== 'rejected' && attempt.sent.amountCents === cents;
  const canPropose =
    phase === 'live' &&
    !alreadySent &&
    !error &&
    cents > 0 &&
    isAtLeastMinimum(current, snapshot.ante, snapshot.pot) &&
    cents <= Math.round(snapshot.pot * 100);
  // Why "Proponi" is off while the bet is too small, as on the dealer's screen (an error says it itself)
  const hint = error ? null : minimumHint(current, snapshot.ante, snapshot.pot);

  const propose = () => {
    haptic(14, true);
    const draft: ProposalDraft = {
      playerId: me.id,
      amountCents: cents,
      seq: nextSeq(snapshot.seq, Math.max(attempt?.sent.seq ?? 0, own?.seq ?? 0)),
    };
    const at = Date.now();
    setAttempt({ sent: { ...draft, turn, sentAt: at }, failed: false, resultAt: null });
    setNow(at);
    // Offline the write stays pending: nothing on screen waits for it, only a refusal is noted
    void send(draft).then(written => {
      if (written) return;
      setAttempt(a => (a && a.sent.seq === draft.seq && a.sent.turn !== '' ? { ...a, failed: true } : a));
    });
  };

  // A room that is gone, or that this page can no longer read, takes no bets (offline it still may)
  const over = phase === 'ended' || phase === 'newer';
  const open = myTurn && !over;
  const outcome = over ? null : message;

  // Your turn starts: on a short phone "Proponi" is below the fold, so bring the panel on screen.
  // Once per turn: the player may scroll away from it.
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) panelRef.current?.scrollIntoView({ block: 'nearest' });
  }, [open, turn]);

  // And a chime says so to a phone lying on the table. Once per turn too.
  const rung = useRef<string | null>(null);
  useEffect(() => {
    if (!open) {
      rung.current = null;
      return;
    }
    if (rung.current === turn) return;
    rung.current = turn;
    if (chime) playTurnChime();
  }, [open, turn, chime]);

  // With nothing to show, the live region stays (for screen readers) without taking room on the page
  return (
    <div className={open || outcome ? 'flex flex-col gap-2' : 'sr-only'}>
      {open && (
        <section
          ref={panelRef}
          aria-labelledby="tocca-a-te"
          // As wide as the dealer's controls, so the keys fall on the same rows
          className="-mx-2 scroll-mb-3 flex flex-col gap-2.5 rounded-2xl bg-black/30 px-2 py-3 shadow-[inset_0_0_0_1.5px_var(--color-gold)]"
        >
          <h2 id="tocca-a-te" className="text-center font-display text-2xl leading-tight text-white">Tocca a te</h2>
          <BetPad
            bet={bet}
            onBet={setBet}
            error={error}
            ante={snapshot.ante}
            pot={snapshot.pot}
            allInDisabled={!snapshot.allInAllowed}
            sound
          />
          {hint && <p className="text-center text-xs text-felt-text">{hint}</p>}
          <button
            type="button"
            onClick={propose}
            disabled={!canPropose}
            className="min-h-[52px] w-full rounded-2xl bg-porcelain text-lg font-bold text-ink disabled:opacity-40"
          >
            {current > 0 && !error ? `Proponi ${formatEuro(current)}` : 'Proponi'}
          </button>
        </section>
      )}
      <p
        ref={outcomeRef}
        role="status"
        data-testid="proposal-outcome"
        className={outcome ? `scroll-mb-3 rounded-xl bg-black/30 px-3 py-2 text-center text-sm font-semibold ${TONE[outcome.kind]}` : undefined}
      >
        {outcome?.text}
      </p>
    </div>
  );
};
