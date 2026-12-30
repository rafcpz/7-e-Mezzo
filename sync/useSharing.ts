// Thin React hook over HostSync: the dealer's phone shares the game, hears the bet proposals and
// counts the connected phones. It sits outside the game rules and never blocks a move. The HostSync
// is created in effects (never in a render), so a StrictMode double mount just stops it and resumes
// the same stored room.
import { useCallback, useEffect, useRef, useState } from 'react';
import { GameState } from '../types';
import type { GameStore } from '../gameStore';
import type { MoveKind } from './cardMove';
import type { HostCards, HostStatus, HostSync } from './hostSync';
import type { AcceptedBet, TableNow } from './proposalDesk';
import { clearHostedRoom, loadHostedRoom, newRoomId, saveHostedRoom } from './room';
import { loadChannel, withChannel } from './loadChannel';
import { syncAvailable } from './syncConfig';
import type { ViewBetChange } from './snapshot';
import type { Denom } from '../tavolo/coinPhysics';

/** How the proposals reach the game screen. */
export interface TableBridge {
  current: () => TableNow; // the game and the selected challenger as they are right now
  onAccepted: (bet: AcceptedBet) => void; // only fills the bet field: the dealer plays the hand
}

/** What the game screen gives to sharing besides the game and its challenger. */
export interface SharingOptions {
  table?: TableBridge;
  betChange?: ViewBetChange | null; // the same object for as long as it stands: it is published when it changes
  betCents?: number | null; // what the challenger is betting, with a real deck
  coins?: () => Denom[] | null; // the pieces in this phone's plate, once the last move has landed
  own?: string | null; // the player this phone is («Io sono»): claimed, so no other phone can be them
  onTurnedAway?: (playerId: string) => void; // another phone had that player first
  /** Only for a game with the app's own cards (it never changes during a game). */
  cards?: { store: GameStore; challengerId: () => string };
}

export interface Sharing {
  available: boolean;
  roomId: string | null;
  status: 'off' | HostStatus;
  viewers: number | null; // connected phones; null when not sharing, not live or unknown
  taken: string[]; // the players other phones hold
  missing: string[] | null; // the app's cards: the players with no phone; null while that is not known
  refused: boolean; // the app's cards: the database refuses them, its rules are old
  play(playerId: string, kind: MoveKind, amountCents?: number): boolean; // this phone's own tap
  start(): Promise<void>;
  stop(): Promise<void>;
}

export function useSharing(
  state: GameState,
  challengerId: string,
  { table, betChange = null, betCents = null, coins, own = null, onTurnedAway, cards }: SharingOptions = {},
): Sharing {
  const [available] = useState(() => syncAvailable());
  // The latest bridge, so that the HostSync need not be created again when it changes
  const tableRef = useRef(table);
  tableRef.current = table;
  const coinsRef = useRef(coins);
  coinsRef.current = coins;
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const ownRef = useRef(own);
  ownRef.current = own;
  const [missing, setMissing] = useState<string[] | null>(null);
  const [refused, setRefused] = useState(false);
  const [viewers, setViewers] = useState<number | null>(null);
  // A room stored on this device is resumed without a new warning: consent was given for this game
  const [roomId, setRoomId] = useState<string | null>(() => (syncAvailable() ? loadHostedRoom() : null));
  const [status, setStatus] = useState<'off' | HostStatus>(() => (roomId ? 'starting' : 'off'));
  const [host, setHost] = useState<HostSync | null>(null);
  // Bumped on a state change after a failed load, so the load is tried again (never in a loop)
  const [attempt, setAttempt] = useState(0);

  // Creates the HostSync when a room is set; stops it on unmount (the room stays, to resume it)
  useEffect(() => {
    if (roomId === null) return;
    let cancelled = false;
    let created: HostSync | null = null;
    // The sync code loads together with the channel, so it stays out of the main chunk
    const desk = cardsRef.current ? import('./cardDesk') : null;
    Promise.all([loadChannel(), import('./hostSync'), desk]).then(
      ([channel, { HostSync }, desk]) => {
        if (cancelled) return; // unmounted while the channel loaded: nothing may stay live
        if (!channel) { setStatus('error'); return; }
        const bridge = tableRef.current && {
          current: () => tableRef.current!.current(),
          onAccepted: (bet: AcceptedBet) => tableRef.current!.onAccepted(bet),
        };
        const dealing: HostCards | undefined = desk && cardsRef.current ? {
          CardDesk: desk.CardDesk,
          store: cardsRef.current.store,
          challengerId: () => cardsRef.current!.challengerId(),
          ownPlayerId: () => ownRef.current,
          onMissing: ids => { if (!cancelled) setMissing(ids); },
          onRefused: is => { if (!cancelled) setRefused(is); },
        } : undefined;
        try {
          created = new HostSync({
            channel,
            roomId,
            onStatus: s => { if (!cancelled) setStatus(s); },
            onViewers: n => { if (!cancelled) setViewers(n); },
            ...bridge,
            cards: dealing,
          });
        } catch {
          setStatus('error');
          return;
        }
        setHost(created);
      },
      () => { if (!cancelled) setStatus('error'); },
    );
    return () => {
      cancelled = true;
      created?.stop();
      setViewers(null);
      setMissing(null);
      setRefused(false);
    };
  }, [roomId, attempt]);

  // Publishes the current state; also runs once the HostSync exists, so a resume publishes promptly
  const cardsNow = cards ? cards.store.getState().cards : null;
  useEffect(() => {
    host?.update(state, challengerId, betChange, cardsNow, betCents, coinsRef.current?.() ?? null);
    // A failed load is tried again on the next change of the game
    if (host === null && roomId !== null && status === 'error') {
      setStatus('starting');
      setAttempt(a => a + 1);
    }
  }, [host, state, challengerId, betChange, cardsNow, betCents]);

  // The player this phone is needs no other: who is missing, and where the covered cards go, change
  useEffect(() => host?.refreshCards(), [host, own]);

  // Who holds which player. Only once the room is there: the database refuses a claim before that
  const published = host !== null && status !== 'starting';
  const [taken, setTaken] = useState<string[]>([]);
  useEffect(() => {
    if (!published || roomId === null) return;
    let current = true;
    const stop = withChannel(channel => [channel.watchClaims(roomId, ids => { if (current) setTaken(ids); })]);
    return () => {
      current = false;
      stop();
      setTaken([]);
    };
  }, [published, roomId]);

  const turnedAway = useRef(onTurnedAway);
  turnedAway.current = onTurnedAway;
  useEffect(() => {
    if (!published || roomId === null || own === null) return;
    let current = true;
    const stop = withChannel(channel => [
      channel.claimPlayer(roomId, own, claim => {
        if (current && claim === 'taken') turnedAway.current?.(own);
      }),
    ]);
    return () => {
      current = false;
      stop();
    };
  }, [published, roomId, own]);

  const start = useCallback(async () => {
    if (!syncAvailable() || roomId !== null) return;
    const id = newRoomId();
    saveHostedRoom(id);
    setStatus('starting');
    setRoomId(id);
  }, [roomId]);

  const stop = useCallback(async () => {
    const id = roomId;
    const current = host;
    setHost(null);
    setRoomId(null);
    setStatus('off');
    clearHostedRoom();
    if (id === null) return;
    if (current) {
      await current.close();
    } else {
      try {
        const channel = await loadChannel();
        await channel?.closeRoom(id);
      } catch {
        // the room may stay on the server until it expires
      }
    }
  }, [roomId, host]);

  const play = useCallback(
    (playerId: string, kind: MoveKind, amountCents?: number) => host?.play(playerId, kind, amountCents) ?? false,
    [host],
  );

  return { missing, refused, play, available, roomId, status, viewers: status === 'live' ? viewers : null, taken, start, stop };
}
