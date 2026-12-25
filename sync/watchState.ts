import type { ChannelStatus } from './channel';
import { isExpired, parseSnapshot, type ViewSnapshot } from './snapshot';

// Pure state of the watch page: what the viewer sees, whatever the channel does.

export type WatchPhase = 'connecting' | 'live' | 'offline' | 'ended' | 'newer' | 'older' | 'invalid';

export interface WatchState {
  phase: WatchPhase;
  snapshot: ViewSnapshot | null;
  receivedAt: number | null;
}

export const initialWatch: WatchState = { phase: 'connecting', snapshot: null, receivedAt: null };

export function applyJson(state: WatchState, json: string | null, now: number): WatchState {
  if (json === null) return { ...state, phase: 'ended' };
  const parsed = parseSnapshot(json);
  if (!parsed.ok) {
    if (parsed.reason === 'newer') return { ...state, phase: 'newer' };
    return state.snapshot ? state : { ...state, phase: parsed.reason };
  }
  if (isExpired(parsed.snapshot, now)) return { ...state, phase: 'ended' };
  return { phase: 'live', snapshot: parsed.snapshot, receivedAt: now };
}

export function applyStatus(state: WatchState, status: ChannelStatus): WatchState {
  if (!state.snapshot) return state;
  if (status === 'offline' && (state.phase === 'live' || state.phase === 'connecting')) return { ...state, phase: 'offline' };
  if (status === 'live' && state.phase === 'offline') return { ...state, phase: 'live' };
  return state;
}

export function staleSeconds(state: WatchState, now: number): number | null {
  if (state.phase !== 'offline' || state.receivedAt === null) return null;
  return Math.max(0, Math.floor((now - state.receivedAt) / 1000));
}
