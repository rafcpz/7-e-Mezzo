import { describe, expect, it } from 'vitest';
import { FIREBASE_CONFIG, chooseBackend, syncAvailable } from './syncConfig';

describe('chooseBackend', () => {
  it('is null without configuration and without the local flag', () => {
    expect(chooseBackend(null, false)).toBeNull();
  });
  it('picks firebase when there is a configuration', () => {
    expect(chooseBackend({ apiKey: 'x' }, false)).toBe('firebase');
  });
  it('picks the local channel when the flag is on, even without configuration', () => {
    expect(chooseBackend(null, true)).toBe('local');
  });
  it('gives the local flag precedence over the configuration', () => {
    expect(chooseBackend({ apiKey: 'x' }, true)).toBe('local');
  });
});

describe('syncAvailable', () => {
  it('is on once the Firebase project configuration is filled in', () => {
    expect(FIREBASE_CONFIG).not.toBeNull();
    expect(syncAvailable()).toBe(true);
  });
});
