import type { FirebaseOptions } from 'firebase/app';

/**
 * Configurazione web del progetto Firebase. È pubblica per progettazione (la sicurezza sono le
 * regole del database in `firebase/database.rules.json`). Resta `null` finché non si seguono i
 * passi di `firebase/SETUP.md`: poi incollare qui la configurazione web del progetto.
 */
export const FIREBASE_CONFIG: FirebaseOptions | null = null;

/** Chiave `localStorage` che accende il canale locale (solo in sviluppo). */
export const LOCAL_CHANNEL_FLAG = '7-e-mezzo:canale';

export type BackendChoice = 'firebase' | 'local' | null;

/** `devLocal` ha la precedenza; `null` se non c'è né configurazione né flag. */
export function chooseBackend(config: unknown | null, devLocal: boolean): BackendChoice {
  if (devLocal) return 'local';
  if (config) return 'firebase';
  return null;
}

/** Vero solo in sviluppo e con il flag del canale locale acceso. */
export function devLocalEnabled(): boolean {
  if (!import.meta.env.DEV) return false;
  try {
    return window.localStorage.getItem(LOCAL_CHANNEL_FLAG) === 'locale';
  } catch {
    return false;
  }
}

export function syncAvailable(): boolean {
  return chooseBackend(FIREBASE_CONFIG, devLocalEnabled()) !== null;
}
