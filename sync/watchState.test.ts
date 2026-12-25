import { describe, it, expect } from 'vitest';
import { applyJson, applyStatus, initialWatch, staleSeconds } from './watchState';
import { buildSnapshot, serializeSnapshot, SNAPSHOT_MAX_AGE_MS } from './snapshot';
import { createGameState, DEFAULT_RULES } from '../gameState';

const NOW = 1_800_000_000_000;

const json = (at = NOW, seq = 1): string => {
  let n = 0;
  const state = createGameState(['Anna', 'Bruno'], 0.2, DEFAULT_RULES, () => `p${++n}`);
  return serializeSnapshot(buildSnapshot(state, '', seq, at));
};

describe('watchState', () => {
  it('starts connecting with nothing to show', () => {
    expect(initialWatch).toEqual({ phase: 'connecting', snapshot: null, receivedAt: null });
  });

  it('a valid snapshot makes it live and remembers when it arrived', () => {
    const s = applyJson(initialWatch, json(NOW - 5000), NOW);
    expect(s.phase).toBe('live');
    expect(s.snapshot?.players).toHaveLength(2);
    expect(s.receivedAt).toBe(NOW);
  });

  it('null before any data means the room does not exist or is over', () => {
    const s = applyJson(initialWatch, null, NOW);
    expect(s.phase).toBe('ended');
    expect(s.snapshot).toBeNull();
  });

  it('null after data keeps the last snapshot and ends', () => {
    const live = applyJson(initialWatch, json(), NOW);
    const s = applyJson(live, null, NOW + 1000);
    expect(s.phase).toBe('ended');
    expect(s.snapshot).toEqual(live.snapshot);
  });

  it('a newer format asks for a refresh but keeps the last good snapshot', () => {
    const live = applyJson(initialWatch, json(), NOW);
    const s = applyJson(live, JSON.stringify({ v: 4 }), NOW + 1000);
    expect(s.phase).toBe('newer');
    expect(s.snapshot).toEqual(live.snapshot);
    expect(applyJson(initialWatch, JSON.stringify({ v: 4 }), NOW).snapshot).toBeNull();
  });

  it('a central phone on an older app is told apart from a wrong link, until it is reloaded', () => {
    const s = applyJson(initialWatch, JSON.stringify({ v: 2 }), NOW);
    expect(s).toMatchObject({ phase: 'older', snapshot: null });
  });

  it('garbage keeps the last good snapshot; with none it is invalid', () => {
    const live = applyJson(initialWatch, json(), NOW);
    expect(applyJson(live, '{nope', NOW + 1000)).toEqual(live);
    expect(applyJson(initialWatch, '{nope', NOW).phase).toBe('invalid');
    expect(applyJson(initialWatch, JSON.stringify({ v: 1, players: 3 }), NOW).phase).toBe('invalid');
  });

  it('a snapshot older than twelve hours counts as ended', () => {
    const s = applyJson(initialWatch, json(NOW - SNAPSHOT_MAX_AGE_MS - 1), NOW);
    expect(s.phase).toBe('ended');
  });

  it('going offline keeps the snapshot and counts the seconds since the last update', () => {
    const live = applyJson(initialWatch, json(), NOW);
    const off = applyStatus(live, 'offline');
    expect(off.phase).toBe('offline');
    expect(off.snapshot).toEqual(live.snapshot);
    expect(staleSeconds(off, NOW + 12_400)).toBe(12);
    expect(staleSeconds(live, NOW + 12_400)).toBeNull();
    expect(staleSeconds(off, NOW - 5)).toBe(0);
  });

  it('offline before any data changes nothing', () => {
    expect(applyStatus(initialWatch, 'offline')).toEqual(initialWatch);
  });

  it('coming back online resumes live', () => {
    const off = applyStatus(applyJson(initialWatch, json(), NOW), 'offline');
    expect(applyStatus(off, 'live').phase).toBe('live');
    expect(applyStatus(off, 'connecting').phase).toBe('offline');
  });

  it('status changes cannot revive an ended room', () => {
    const ended = applyJson(applyJson(initialWatch, json(), NOW), null, NOW + 1);
    expect(applyStatus(ended, 'live').phase).toBe('ended');
    expect(applyStatus(ended, 'offline').phase).toBe('ended');
  });

  it('a valid snapshot after ended brings it back to live', () => {
    const ended = applyJson(applyJson(initialWatch, json(), NOW), null, NOW + 1);
    expect(applyJson(ended, json(NOW + 2000, 2), NOW + 2000).phase).toBe('live');
  });
});
