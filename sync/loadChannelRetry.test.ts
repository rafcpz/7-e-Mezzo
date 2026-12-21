import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.resetModules();
  vi.doUnmock('./syncConfig');
  vi.doUnmock('./firebaseChannel');
});

describe('loadChannel', () => {
  it('retries after a failed load instead of caching the rejection', async () => {
    vi.resetModules();
    vi.doMock('./syncConfig', () => ({
      FIREBASE_CONFIG: { apiKey: 'x' },
      chooseBackend: () => 'firebase',
      devLocalEnabled: () => false,
    }));
    const channel = { publish: vi.fn(), closeRoom: vi.fn(), watch: vi.fn() };
    let fail = true;
    vi.doMock('./firebaseChannel', () => {
      if (fail) throw new Error('chunk non caricato');
      return { createFirebaseChannel: () => channel };
    });
    const { loadChannel } = await import('./loadChannel');
    await expect(loadChannel()).rejects.toThrow();
    fail = false;
    await expect(loadChannel()).resolves.toBe(channel);
    expect(loadChannel()).toBe(loadChannel()); // memoized again once it succeeded
  });
});
