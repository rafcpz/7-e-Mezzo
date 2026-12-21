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
  answer: (uid: string, seq: number, result: ProposalResult) => void;
  onAccepted: (bet: AcceptedBet) => void;
}

// Answers sent per proposal before giving up: a write that is refused for good must not loop
const MAX_ANSWERS = 3;

interface Judged {
  seq: number;
  result?: ProposalResult; // unset until decided (and for good if judging failed)
  sent: number; // answers sent so far
}

export class ProposalDesk {
  private readonly options: ProposalDeskOptions;
  private readonly judged = new Map<string, Judged>(); // the newest proposal of each phone
  private applied: { uid: string; seq: number; at: number; turn: string; from: number } | null = null;

  constructor(options: ProposalDeskOptions) {
    this.options = options;
  }

  /**
   * The channel's whole list, delivered again on every change. Each proposal (same phone, same seq)
   * is judged once; while it comes back without the answer given, the same answer is sent again, for
   * a write can be lost when the line drops. Never throws.
   */
  receive(list: Proposal[]): void {
    const fresh: Proposal[] = [];
    for (const proposal of list) {
      const known = this.judged.get(proposal.uid);
      if (known && proposal.seq <= known.seq) {
        if (proposal.seq === known.seq && proposal.result !== known.result && known.sent < MAX_ANSWERS) {
          this.send(proposal.uid, known);
        }
      } else if (proposal.result === undefined) {
        this.judged.set(proposal.uid, { seq: proposal.seq, sent: 0 });
        fresh.push(proposal);
      }
    }
    for (const proposal of fresh.sort((a, b) => a.at - b.at)) {
      try {
        this.judge(proposal);
      } catch {
        // one failing callback must not stop the other proposals, nor reach the channel
      }
    }
  }

  // Nothing to say to a phone that has proposed something else since
  private decide(uid: string, seq: number, result: ProposalResult): void {
    const judged = this.judged.get(uid);
    if (judged?.seq !== seq) return;
    judged.result = result;
    this.send(uid, judged);
  }

  private send(uid: string, judged: Judged): void {
    if (judged.result === undefined) return;
    judged.sent++;
    try {
      this.options.answer(uid, judged.seq, judged.result);
    } catch {
      // sent again if the proposal comes back without it
    }
  }

  private judge({ uid, playerId, amountCents, seq, at }: Proposal): void {
    const now = this.options.current();
    const { from, next } = this.options.turnRange(now);
    const snapshot = snapshotSeqOf(seq);
    const player = now.state.players.find((p) => p.id === playerId);
    const good =
      at > (this.applied?.at ?? -Infinity) &&
      snapshot >= from &&
      snapshot < next &&
      player !== undefined &&
      isValidBet(playerId, amountCents, now.state, now.challengerId);
    if (!good) {
      this.decide(uid, seq, 'rejected');
      return;
    }
    const turn = turnKey(now.state, now.challengerId);
    this.options.onAccepted({ playerId, name: player.name, amountCents, turn });
    const replaced = this.applied;
    this.applied = { uid, seq, at, turn, from };
    this.decide(uid, seq, 'accepted');
    // Another phone's bet was in the field for this very turn, and no longer is. This is news to that
    // phone, so it is sent even if the earlier answer has used up its repeats.
    if (replaced && replaced.uid !== uid && replaced.turn === turn && replaced.from === from) {
      this.decide(replaced.uid, replaced.seq, 'rejected');
    }
  }
}
