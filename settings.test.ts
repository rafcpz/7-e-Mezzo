import { describe, expect, it } from 'vitest';
import { CARD_SKINS, DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, saveCardSkin, saveSettings } from './settings';

const fakeStorage = (initial?: string) => {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(SETTINGS_KEY, initial);
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe('settings', () => {
  const lastGame = { ante: 0.5, rules: { allowAllInFirstGiro: true, giriPerDealer: null }, deck: 'nostro' as const };

  it('round-trips lastGame', () => {
    const storage = fakeStorage();
    saveSettings({ ...DEFAULT_SETTINGS, lastGame }, storage);
    expect(loadSettings(storage).lastGame).toEqual(lastGame);
    const recovering = { ...lastGame, rules: { ...lastGame.rules, giriPerDealer: 3, recoverGiri: true } };
    saveSettings({ ...DEFAULT_SETTINGS, lastGame: recovering }, storage);
    expect(loadSettings(storage).lastGame).toEqual(recovering);
    const house = { ...lastGame, rules: { ...lastGame.rules, burnFours: true, freeBank: true } };
    saveSettings({ ...DEFAULT_SETTINGS, lastGame: house }, storage);
    expect(loadSettings(storage).lastGame).toEqual(house);
  });

  it('remembers who played, and forgets only the names when they are damaged', () => {
    const storage = fakeStorage();
    const played = { ...lastGame, deck: 'app' as const, alone: true as const, table: [{ name: 'Anna', me: true as const }, { name: '' }], solo: [{ name: 'Anna' }, { name: 'Gino', bot: true as const }] };
    saveSettings({ ...DEFAULT_SETTINGS, lastGame: played }, storage);
    expect(loadSettings(storage).lastGame).toEqual(played);
    for (const table of ['x', [null], [{ name: 3 }], {}]) {
      const damaged = fakeStorage(JSON.stringify({ ...DEFAULT_SETTINGS, lastGame: { ...lastGame, table, alone: 'si' } }));
      expect(loadSettings(damaged).lastGame).toEqual(lastGame);
    }
  });

  it('a stored object without lastGame loads it as null', () => {
    const storage = fakeStorage(JSON.stringify({ sound: false, motion: 'full', motionNoticeDismissed: true }));
    expect(loadSettings(storage)).toEqual({ sound: false, motion: 'full', motionNoticeDismissed: true, light: 'alogena', cardSkin: 'gioco', lastGame: null });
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
      expect(loadSettings(storage)).toEqual({ sound: false, motion: 'full', motionNoticeDismissed: true, light: 'alogena', cardSkin: 'gioco', lastGame: null });
    }
  });

  it('the light starts as the halogen lamp, also for settings saved before it existed', () => {
    expect(DEFAULT_SETTINGS.light).toBe('alogena');
    const old = { sound: false, motion: 'full', motionNoticeDismissed: true, lastGame };
    expect(loadSettings(fakeStorage(JSON.stringify(old)))).toEqual({ ...old, light: 'alogena', cardSkin: 'gioco' });
    expect(loadSettings(fakeStorage(JSON.stringify({ ...old, light: 'x' })))).toEqual({ ...old, light: 'alogena', cardSkin: 'gioco' });
  });

  it('round-trips the chosen light', () => {
    const storage = fakeStorage();
    saveSettings({ ...DEFAULT_SETTINGS, light: 'diffusa' }, storage);
    expect(loadSettings(storage).light).toBe('diffusa');
  });

  it('remembers the deck of the last game; before the choice existed it was their own', () => {
    const storage = fakeStorage();
    saveSettings({ ...DEFAULT_SETTINGS, lastGame: { ...lastGame, deck: 'app' } }, storage);
    expect(loadSettings(storage).lastGame?.deck).toBe('app');
    for (const deck of [undefined, 'boh']) {
      const old = fakeStorage(JSON.stringify({ ...DEFAULT_SETTINGS, lastGame: { ...lastGame, deck } }));
      expect(loadSettings(old).lastGame).toEqual(lastGame);
    }
  });

  it('an unknown or missing skin is the first one, the other settings stay', () => {
    expect(DEFAULT_SETTINGS.cardSkin).toBe('gioco');
    for (const cardSkin of [undefined, 'boh', 7]) {
      const storage = fakeStorage(JSON.stringify({ ...DEFAULT_SETTINGS, sound: false, cardSkin }));
      expect(loadSettings(storage)).toEqual({ ...DEFAULT_SETTINGS, sound: false });
    }
  });

  it('remembers each deck, and saving the deck leaves the rest as it is', () => {
    for (const { id } of CARD_SKINS) {
      const storage = fakeStorage(JSON.stringify({ ...DEFAULT_SETTINGS, sound: false, light: 'diffusa' }));
      saveCardSkin(id, storage);
      expect(loadSettings(storage)).toEqual({ ...DEFAULT_SETTINGS, sound: false, light: 'diffusa', cardSkin: id });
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
    saveSettings({ sound: false, motion: 'full', motionNoticeDismissed: true, light: 'alogena', cardSkin: 'gioco', lastGame: null }, storage);
    expect(loadSettings(storage)).toEqual({ sound: false, motion: 'full', motionNoticeDismissed: true, light: 'alogena', cardSkin: 'gioco', lastGame: null });
  });

  it('a save from before the reduced-motion notice counts as not dismissed', () => {
    const storage = fakeStorage(JSON.stringify({ sound: false, motion: 'auto' }));
    expect(loadSettings(storage)).toEqual({ sound: false, motion: 'auto', motionNoticeDismissed: false, light: 'alogena', cardSkin: 'gioco', lastGame: null });
  });

  it('keeps the animations turned off', () => {
    const storage = fakeStorage();
    saveSettings({ ...DEFAULT_SETTINGS, motion: 'none' }, storage);
    expect(loadSettings(storage).motion).toBe('none');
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
