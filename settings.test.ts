import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, saveSettings } from './settings';

const fakeStorage = (initial?: string) => {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(SETTINGS_KEY, initial);
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe('settings', () => {
  const lastGame = { ante: 0.5, rules: { allowAllInFirstGiro: true, giriPerDealer: null } };

  it('round-trips lastGame', () => {
    const storage = fakeStorage();
    saveSettings({ ...DEFAULT_SETTINGS, lastGame }, storage);
    expect(loadSettings(storage).lastGame).toEqual(lastGame);
  });

  it('a stored object without lastGame loads it as null', () => {
    const storage = fakeStorage(JSON.stringify({ sound: false, motion: 'full', motionNoticeDismissed: true }));
    expect(loadSettings(storage)).toEqual({ sound: false, motion: 'full', motionNoticeDismissed: true, lastGame: null });
  });

  it('a malformed lastGame loads as null and leaves the other settings intact', () => {
    const bad = [
      'x',
      { ante: -1, rules: lastGame.rules },
      { ante: 0.5, rules: { allowAllInFirstGiro: 'si', giriPerDealer: 3 } },
      { ante: 0.5, rules: { allowAllInFirstGiro: true, giriPerDealer: 0 } },
      { ante: 0.5, rules: { allowAllInFirstGiro: true, giriPerDealer: 2.5 } },
      { ante: 0.5 },
    ];
    for (const lg of bad) {
      const storage = fakeStorage(JSON.stringify({ sound: false, motion: 'full', motionNoticeDismissed: true, lastGame: lg }));
      expect(loadSettings(storage)).toEqual({ sound: false, motion: 'full', motionNoticeDismissed: true, lastGame: null });
    }
  });

  it('uses the dedicated key', () => {
    expect(SETTINGS_KEY).toBe('7-e-mezzo:impostazioni');
  });

  it('returns the defaults when nothing is saved', () => {
    expect(loadSettings(fakeStorage())).toEqual(DEFAULT_SETTINGS);
  });

  it('round-trips saved settings', () => {
    const storage = fakeStorage();
    saveSettings({ sound: false, motion: 'full', motionNoticeDismissed: true, lastGame: null }, storage);
    expect(loadSettings(storage)).toEqual({ sound: false, motion: 'full', motionNoticeDismissed: true, lastGame: null });
  });

  it('a save from before the reduced-motion notice counts as not dismissed', () => {
    const storage = fakeStorage(JSON.stringify({ sound: false, motion: 'auto' }));
    expect(loadSettings(storage)).toEqual({ sound: false, motion: 'auto', motionNoticeDismissed: false, lastGame: null });
  });

  it('falls back to the defaults for invalid JSON', () => {
    expect(loadSettings(fakeStorage('{not json'))).toEqual(DEFAULT_SETTINGS);
  });

  it('falls back to the defaults for wrong types', () => {
    expect(loadSettings(fakeStorage(JSON.stringify({ sound: 'yes', motion: 'auto' })))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(fakeStorage(JSON.stringify({ sound: true, motion: 'slow' })))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(fakeStorage(JSON.stringify({ sound: true, motion: 'auto', motionNoticeDismissed: 'yes' })))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(fakeStorage('null'))).toEqual(DEFAULT_SETTINGS);
  });

  it('does not throw when the storage throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(DEFAULT_SETTINGS, broken)).not.toThrow();
  });
});
