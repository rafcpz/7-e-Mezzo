/** Short vibration where the device supports it (Android); silently ignored elsewhere. */
export const haptic = (ms: number, enabled: boolean): void => {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(ms);
  } catch {
    // not supported in this context (e.g. permissions policy): no feedback, no error
  }
};
