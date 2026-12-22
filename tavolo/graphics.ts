// Which drawing of the table to use. The WebGPU one (tavolo/gpu/) is tried everywhere; today's 2D drawing
// is what is on screen until it is ready, and stays where it cannot run.

export const GRAPHICS_KEY = '7-e-mezzo:grafica';
/** 'auto' tries WebGPU; on the dev server only, '2d' never does and 'prova' draws small and quick, for the tests. */
export type GraphicsMode = 'auto' | '2d' | 'prova';

export function graphicsMode(dev = import.meta.env.DEV, storage?: Pick<Storage, 'getItem'>): GraphicsMode {
  if (!dev) return 'auto';
  try {
    const v = (storage ?? localStorage).getItem(GRAPHICS_KEY);
    return v === '2d' || v === 'prova' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

/** A device may be lost once for a harmless reason (a locked phone); if it happens again, stop trying. */
export const graphicsPlan = (losses: number): 'retry' | 'stop' => (losses < 2 ? 'retry' : 'stop');

/** Resolves when the page is on screen: a hidden page may not get a device. */
export const whenVisible = () => new Promise<void>(resolve => {
  if (document.visibilityState === 'visible') { resolve(); return; }
  const check = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', check); resolve(); } };
  document.addEventListener('visibilitychange', check);
});
