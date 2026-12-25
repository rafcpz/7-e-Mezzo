import type { GameRules } from './types';
import type { SavedSeat } from './setupSeats';
import { useCallback, useEffect, useRef, useState } from 'react';

export const SETTINGS_KEY = '7-e-mezzo:impostazioni';

/** 'auto' (until the user touches the switch) follows prefers-reduced-motion; 'full' and 'none' are their choice. */
export type Motion = 'auto' | 'full' | 'none';
export type TableLight = 'alogena' | 'diffusa';
/** «Ho un mazzo di carte», or the app's cards. */
export type DeckChoice = 'nostro' | 'app';

/** The decks this version draws, the first is the default. Only names here: the drawings (carte/skin.ts)
    are not in the main bundle. `gioco`, the Neapolitan one, is the id phones have saved since before the others. */
export const CARD_SKINS = [
  { id: 'gioco', name: 'Napoletane' },
  { id: 'romagnole', name: 'Romagnole' },
  { id: 'piacentine', name: 'Piacentine' },
  { id: 'siciliane', name: 'Siciliane' },
  { id: 'trevisane', name: 'Trevisane' },
] as const;
export type CardSkinId = (typeof CARD_SKINS)[number]['id'];

export interface LastGame {
  ante: number;
  rules: GameRules;
  deck: DeckChoice;
  alone?: true;        // «Gioco da solo»: the app's cards with one person
  table?: SavedSeat[]; // who sat at the last game with others, and who of them played on this phone
  solo?: SavedSeat[];  // and at the last one alone
}

export interface Settings {
  sound: boolean;
  motion: Motion;
  motionNoticeDismissed: boolean; // the user chose "Va bene così" on the reduced-motion notice
  light: TableLight; // the lamp over the table, in the WebGPU drawing only
  cardSkin: string; // how this phone draws the app's cards; ids in carte/skin.ts
  lastGame: LastGame | null; // the setup proposes these next time
}

export const DEFAULT_SETTINGS: Settings = { sound: true, motion: 'auto', motionNoticeDismissed: false, light: 'alogena', cardSkin: CARD_SKINS[0].id, lastGame: null };

// Some browsers (private mode, blocked storage) throw just for touching localStorage.
const defaultStorage = (): Storage | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
};

const parseSeats = (v: unknown): SavedSeat[] | undefined =>
  Array.isArray(v) && v.every(s => typeof s === 'object' && s !== null && typeof s.name === 'string')
    ? v.map(({ name, bot, me }) => ({ name, ...(bot === true ? { bot } : {}), ...(me === true ? { me } : {}) }))
    : undefined;

const parseLastGame = (v: unknown): Settings['lastGame'] => {
  if (typeof v !== 'object' || v === null) return null;
  const { ante, rules, deck, alone, table, solo } = v as Record<string, unknown>;
  if (typeof ante !== 'number' || !Number.isFinite(ante) || ante <= 0) return null;
  if (typeof rules !== 'object' || rules === null) return null;
  const { allowAllInFirstGiro, giriPerDealer, recoverGiri, burnFours, freeBank } = rules as Record<string, unknown>;
  if (typeof allowAllInFirstGiro !== 'boolean') return null;
  if (giriPerDealer !== null && !(typeof giriPerDealer === 'number' && Number.isInteger(giriPerDealer) && giriPerDealer >= 1)) return null;
  const seats = parseSeats(table);
  const soloSeats = parseSeats(solo);
  return {
    ante,
    rules: {
      allowAllInFirstGiro, giriPerDealer,
      ...(recoverGiri === true ? { recoverGiri } : {}),
      ...(burnFours === true ? { burnFours } : {}),
      ...(freeBank === true ? { freeBank } : {}),
    },
    deck: deck === 'app' ? 'app' : 'nostro',
    ...(alone === true ? { alone } : {}),
    ...(seats ? { table: seats } : {}),
    ...(soloSeats ? { solo: soloSeats } : {}),
  };
};

// Never throws: missing, unreadable or wrongly typed data gives the defaults.
export const loadSettings = (storage: Pick<Storage, 'getItem'> | undefined = defaultStorage()): Settings => {
  try {
    const raw = storage?.getItem(SETTINGS_KEY);
    if (raw == null) return { ...DEFAULT_SETTINGS };
    const data: unknown = JSON.parse(raw);
    if (
      typeof data === 'object' &&
      data !== null &&
      typeof (data as Settings).sound === 'boolean' &&
      ['auto', 'full', 'none'].includes((data as Settings).motion) &&
      ((data as Settings).motionNoticeDismissed === undefined || typeof (data as Settings).motionNoticeDismissed === 'boolean')
    ) {
      const { sound, motion, motionNoticeDismissed } = data as Partial<Settings> & Pick<Settings, 'sound' | 'motion'>;
      // Settings saved before the notice existed simply have not dismissed it
      const light = (data as { light?: unknown }).light === 'diffusa' ? 'diffusa' : 'alogena';
      const skin = (data as { cardSkin?: unknown }).cardSkin;
      const cardSkin = (CARD_SKINS.find(s => s.id === skin) ?? CARD_SKINS[0]).id;
      return { sound, motion, motionNoticeDismissed: motionNoticeDismissed ?? false, light, cardSkin, lastGame: parseLastGame((data as { lastGame?: unknown }).lastGame) };
    }
  } catch {
    // fall through: use the defaults
  }
  return { ...DEFAULT_SETTINGS };
};

// Never throws: if the device cannot save, the setting just lasts until the page closes.
export const saveSettings = (s: Settings, storage: Pick<Storage, 'setItem'> | undefined = defaultStorage()): void => {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
};

/** The deck alone, over what is saved now: the page of who watches must not undo another tab's settings. */
export const saveCardSkin = (cardSkin: string, storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = defaultStorage()): void =>
  saveSettings({ ...loadSettings(storage), cardSkin }, storage);

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  // Latest value outside render, so back-to-back updates compose before a re-render.
  const latest = useRef(settings);
  useEffect(() => {
    latest.current = settings;
  }, [settings]);
  const update = useCallback((patch: Partial<Settings>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    saveSettings(next); // once per update, outside the state updater
    setSettings(next);
  }, []);
  return [settings, update];
}
