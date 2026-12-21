import { useEffect } from 'react';

/** Keeps the screen on while `active`. Does nothing, and never throws, where the browser has no wake lock. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let pending = false;
    let disposed = false;
    const request = async () => {
      // One lock at a time: skip while a request is in flight or a lock is still held
      // (the browser releases it by itself when the page is hidden, and `released` turns true)
      if (pending || (sentinel && !sentinel.released) || document.visibilityState !== 'visible') return;
      pending = true;
      try {
        const s = await navigator.wakeLock.request('screen');
        if (disposed) void s.release().catch(() => {});
        else sentinel = s;
      } catch {
        // refused (low battery, no permission): the screen just may dim
      } finally {
        pending = false;
      }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void request(); };
    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisible);
      void sentinel?.release().catch(() => {});
      sentinel = null;
    };
  }, [active]);
}
