import { useCallback, useEffect, useRef, useState } from 'react';

export const SETTINGS_KEY = '7-e-mezzo:impostazioni';

export interface Settings {
  sound: boolean;
  motion: 'auto' | 'full'; // 'auto' follows prefers-reduced-motion
  motionNoticeDismissed: boolean; // the user chose "Va bene così" on the reduced-motion notice
}

export const DEFAULT_SETTINGS: Settings = { sound: true, motion: 'auto', motionNoticeDismissed: false };

// Some browsers (private mode, blocked storage) throw just for touching localStorage.
const defaultStorage = (): Storage | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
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
      ((data as Settings).motion === 'auto' || (data as Settings).motion === 'full') &&
      ((data as Settings).motionNoticeDismissed === undefined || typeof (data as Settings).motionNoticeDismissed === 'boolean')
    ) {
      const { sound, motion, motionNoticeDismissed } = data as Partial<Settings> & Pick<Settings, 'sound' | 'motion'>;
      // Settings saved before the notice existed simply have not dismissed it
      return { sound, motion, motionNoticeDismissed: motionNoticeDismissed ?? false };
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
