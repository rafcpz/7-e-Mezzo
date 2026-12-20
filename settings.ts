import { useCallback, useState } from 'react';

export const SETTINGS_KEY = '7-e-mezzo:impostazioni';

export interface Settings {
  sound: boolean;
  motion: 'auto' | 'full'; // 'auto' follows prefers-reduced-motion
}

export const DEFAULT_SETTINGS: Settings = { sound: true, motion: 'auto' };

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
      ((data as Settings).motion === 'auto' || (data as Settings).motion === 'full')
    ) {
      const { sound, motion } = data as Settings;
      return { sound, motion };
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
  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);
  return [settings, update];
}
