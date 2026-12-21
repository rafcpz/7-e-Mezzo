// Thin interface between the game and whatever carries the snapshot to the viewers.
// Implementations: Firebase Realtime Database (production) and a local channel (tests, development).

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
  /** Deletes the room (does nothing if it is not the caller's or does not exist); viewers get `null`. */
  closeRoom(roomId: string): Promise<void>;
  /**
   * Tells the host whether this device reaches the service: at once, then on every change.
   * The returned function stops listening.
   */
  watchConnection(onStatus: (status: ChannelStatus) => void): () => void;
  /** Emits the current state at once, then on every change. The returned function stops listening. */
  watch(roomId: string, handlers: RoomHandlers): () => void;
}
