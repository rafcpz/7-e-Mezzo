import type { FirebaseOptions } from 'firebase/app';

/**
 * Configurazione web del progetto Firebase. È pubblica per progettazione (la sicurezza sono le
 * regole del database in `firebase/database.rules.json`). Progetto `sette-e-mezzo-11bd5`
 * (regione europe-west1). Con `null` la condivisione resta spenta.
 */
export const FIREBASE_CONFIG: FirebaseOptions | null = {
  apiKey: 'AIzaSyDyyuuEQeL9w1S0dd0lke1Tca4CjVU-LiQ',
  authDomain: 'sette-e-mezzo-11bd5.firebaseapp.com',
  databaseURL: 'https://sette-e-mezzo-11bd5-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'sette-e-mezzo-11bd5',
  storageBucket: 'sette-e-mezzo-11bd5.firebasestorage.app',
  messagingSenderId: '427270262096',
  appId: '1:427270262096:web:b4d817f8dd71954c363055',
};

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
