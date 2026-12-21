// Thin interface between the game and whatever carries the snapshot to the viewers, and their bet
// proposals and presence back to the dealer's phone.
// Implementations: Firebase Realtime Database (production) and a local channel (tests, development).
import type { Proposal, ProposalDraft, ProposalResult } from './proposal';

export type ChannelStatus = 'connecting' | 'live' | 'offline';

export interface RoomHandlers {
  /** The room's JSON, or `null` when the room does not exist or was deleted. */
  onJson(json: string | null): void;
  onStatus(status: ChannelStatus): void;
}

export interface SyncChannel {
  /**
   * Creates the room on the first call and updates it afterwards. The promise rejects when the
   * room belongs to another device or the service refuses the write. Never throws synchronously.
   */
  publish(roomId: string, json: string): Promise<void>;
  /**
   * Deletes the room with its proposals and presence (does nothing if it is not the caller's or does
   * not exist); viewers get `null`.
   */
  closeRoom(roomId: string): Promise<void>;
  /**
   * Tells the host whether this device reaches the service: at once, then on every change.
   * The returned function stops listening.
   */
  watchConnection(onStatus: (status: ChannelStatus) => void): () => void;
  /** Emits the current state at once, then on every change. The returned function stops listening. */
  watch(roomId: string, handlers: RoomHandlers): () => void;

  // Bet proposals and presence. None of these throws synchronously, and every returned function may be
  // called at any moment, also before the service has been reached.

  /**
   * Dealer's phone: all the valid proposals of the room, at once and on every change. Nothing is
   * emitted while the room is not the caller's or does not exist; listening goes on until stopped.
   */
  watchProposals(roomId: string, onProposals: (list: Proposal[]) => void): () => void;
  /** Dealer's phone: writes `result` only if the proposal of `uid` still has that `seq`. */
  answerProposal(roomId: string, uid: string, seq: number, result: ProposalResult): Promise<void>;
  /** Dealer's phone: how many phones are connected; `null` when that cannot be known. */
  watchViewers(roomId: string, onCount: (count: number | null) => void): () => void;
  /** Viewer: writes (replaces) its own proposal. Rejects when the room does not exist. */
  sendProposal(roomId: string, draft: ProposalDraft): Promise<void>;
  /** Viewer: its own proposal, with the outcome once it arrives. */
  watchOwnProposal(roomId: string, onProposal: (proposal: Proposal | null) => void): () => void;
  /** Viewer: counts as connected until the returned function is called or the line drops. */
  announceViewer(roomId: string): () => void;
}
