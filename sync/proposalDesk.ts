// The dealer's side of the bet proposals: which one may fill the bet field, and what each phone is
// told. It reads the table and calls back; it never touches the game.
import { GameState } from '../types';
import { isValidBet, Proposal, ProposalResult, snapshotSeqOf, turnKey } from './proposal';

export interface TableNow {
  state: GameState;
  challengerId: string;
}

export interface AcceptedBet {
  playerId: string;
  name: string;
  amountCents: number;
  turn: string; // turnKey of the turn it was accepted in
}

export interface ProposalDeskOptions {
  current: () => TableNow;
  /**
   * The snapshots that show the turn of `now`: from seq `from` up to, not including, `next` (the seq
   * of the next publication). Empty while that turn has not been published.
   */
  turnRange: (now: TableNow) => { from: number; next: number };
  /** A returned promise rejects when the write is lost or refused; `void`: nothing will be known. */
  answer: (uid: string, seq: number, result: ProposalResult) => void | Promise<void>;
  onAccepted: (bet: AcceptedBet) => void;
}

// Sends of one answer before giving up: a write that is refused for good must not loop
const MAX_ANSWERS = 3;
/** Wait before sending a failed answer again; it doubles at each further failure. */
export const ANSWER_RETRY_MS = 1000;

interface Answer {
  result: ProposalResult;
  sent: number; // sends so far
  busy: boolean; // a send is in flight, or waiting to be repeated, or given up
}

// One proposal of one phone. `at` is part of which one it is: a phone that reloads can reuse a seq.
interface Judged {
  seq: number;
  at: number;
  answer?: Answer; // unset while undecided (and for good if left alone, or judging failed)
}

export class ProposalDesk {
  private readonly options: ProposalDeskOptions;
  private readonly judged = new Map<string, Judged>(); // the newest proposal of each phone
  private applied: { uid: string; judged: Judged; turn: string; from: number } | null = null;
  private readonly retries = new Set<ReturnType<typeof setTimeout>>();
  private disposed = false;
  private first = true; // the next list is the one the page starts from

  constructor(options: ProposalDeskOptions) {
    this.options = options;
  }

  /**
   * The channel's whole list, delivered again on every change. Each proposal (same phone, seq and
   * `at`) is judged once. A failed answer is sent again after a delay; one that nothing is known of
   * is also sent again when the proposal comes back without it. Never while a send is in flight, so
   * that the echoes of the channel's own writes don't use up the attempts. Never throws.
   *
   * What the first list shows as accepted was accepted by an earlier page, whose bet field went with
   * it (a reload): those phones are told it was rejected.
   */
  receive(list: Proposal[]): void {
    const { first } = this;
    this.first = false;
    const fresh: Array<[Proposal, Judged]> = [];
    for (const proposal of list) {
      const { uid, seq, at, result } = proposal;
      const known = this.judged.get(uid);
      if (known && seq <= known.seq && at <= known.at) {
        if (seq === known.seq && at === known.at && result !== known.answer?.result) this.send(uid, known);
      } else if (result === undefined) {
        const judged: Judged = { seq, at };
        this.judged.set(uid, judged);
        fresh.push([proposal, judged]);
      } else if (first && result === 'accepted') {
        const judged: Judged = { seq, at };
        this.judged.set(uid, judged);
        this.decide(uid, judged, 'rejected');
      }
    }
    for (const [proposal, judged] of fresh.sort((a, b) => a[0].at - b[0].at)) {
      try {
        this.judge(proposal, judged);
      } catch {
        // one failing callback must not stop the other proposals, nor reach the channel
      }
    }
  }

  /** Gives up on every answer still to be sent: nothing is left scheduled. */
  dispose(): void {
    this.disposed = true;
    for (const retry of this.retries) clearTimeout(retry);
    this.retries.clear();
  }

  // Nothing to say to a phone that has proposed something else since
  private decide(uid: string, judged: Judged, result: ProposalResult): void {
    if (this.judged.get(uid) !== judged) return;
    // A new answer, with its own attempts; what was left of an earlier one is dropped
    judged.answer = { result, sent: 0, busy: false };
    this.send(uid, judged);
  }

  private send(uid: string, judged: Judged): void {
    const { answer } = judged;
    if (this.disposed || !answer || answer.busy || answer.sent >= MAX_ANSWERS) return;
    answer.sent++;
    answer.busy = true;
    const done = () => {
      answer.busy = false;
    };
    const failed = () => {
      if (this.disposed || answer.sent >= MAX_ANSWERS) return;
      const retry = setTimeout(() => {
        this.retries.delete(retry);
        answer.busy = false;
        // Not an answer that has been changed since, nor one to a proposal that has been replaced
        if (judged.answer === answer && this.judged.get(uid) === judged) this.send(uid, judged);
      }, ANSWER_RETRY_MS * 2 ** (answer.sent - 1));
      this.retries.add(retry);
    };
    try {
      const written = this.options.answer(uid, judged.seq, answer.result);
      if (written) written.then(done, failed);
      else done();
    } catch {
      failed();
    }
  }

  private judge({ uid, playerId, amountCents, seq, at }: Proposal, judged: Judged): void {
    const now = this.options.current();
    const { from, next } = this.options.turnRange(now);
    const snapshot = snapshotSeqOf(seq);
    // A snapshot this page has not published: another tab of the dealer may have, and answering would
    // undo what that tab says
    if (snapshot >= next) return;
    const player = now.state.players.find((p) => p.id === playerId);
    const good =
      at > (this.applied?.judged.at ?? -Infinity) &&
      snapshot >= from &&
      player !== undefined &&
      isValidBet(playerId, amountCents, now.state, now.challengerId);
    if (!good) {
      this.decide(uid, judged, 'rejected');
      return;
    }
    const turn = turnKey(now.state, now.challengerId);
    this.options.onAccepted({ playerId, name: player.name, amountCents, turn });
    const replaced = this.applied;
    this.applied = { uid, judged, turn, from };
    this.decide(uid, judged, 'accepted');
    // Another phone's bet was in the field for this very turn, and no longer is. This is news to that
    // phone, so it is sent even if the earlier answer has used up its repeats.
    if (replaced && replaced.uid !== uid && replaced.turn === turn && replaced.from === from) {
      this.decide(replaced.uid, replaced.judged, 'rejected');
    }
  }
}
