import { describe, expect, it, vi } from 'vitest';
import { createInstaller, isIos } from './install';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const IN_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

const page = (userAgent: string, { touch = 5, standalone = false, appleStandalone = false } = {}) =>
  Object.assign(new EventTarget(), {
    navigator: { userAgent, maxTouchPoints: touch, standalone: appleStandalone },
    matchMedia: (query: string) => ({ matches: standalone && query === '(display-mode: standalone)' }),
  }) as unknown as Window;

const offer = (win: Window, prompt = vi.fn(async () => ({ outcome: 'dismissed' }))) => {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
  win.dispatchEvent(event);
  return { event, prompt };
};

describe('isIos', () => {
  it('knows an iPad that calls itself a Mac from a real Mac', () => {
    expect(isIos({ userAgent: IPHONE, maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent: MAC, maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent: MAC, maxTouchPoints: 0 })).toBe(false);
    expect(isIos({ userAgent: ANDROID, maxTouchPoints: 5 })).toBe(false);
  });
});

describe('createInstaller', () => {
  it('has nothing to offer until the browser says so', () => {
    const win = page(ANDROID);
    const installer = createInstaller(win);
    const changed = vi.fn();
    installer.subscribe(changed);
    expect(installer.way()).toBeNull();
    const { event } = offer(win);
    expect(event.defaultPrevented).toBe(true); // no banner of the browser's own
    expect(installer.way()).toBe('prompt');
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('asks once for each offer, and again after a no when the browser offers again', async () => {
    const win = page(ANDROID);
    const installer = createInstaller(win);
    const { prompt } = offer(win);
    await Promise.all([installer.prompt(), installer.prompt()]);
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(installer.way()).toBeNull();
    offer(win);
    expect(installer.way()).toBe('prompt');
  });

  it('never throws when the browser refuses', async () => {
    const win = page(ANDROID);
    const installer = createInstaller(win);
    offer(win, vi.fn(async () => { throw new Error('no'); }));
    await expect(installer.prompt()).resolves.toBeUndefined();
  });

  it('withdraws the offer once installed', () => {
    const win = page(ANDROID);
    const installer = createInstaller(win);
    offer(win);
    win.dispatchEvent(new Event('appinstalled'));
    expect(installer.way()).toBeNull();
  });

  it('gives the steps on an iPhone, not inside another app', () => {
    expect(createInstaller(page(IPHONE)).way()).toBe('steps');
    expect(createInstaller(page(IN_APP)).way()).toBeNull();
  });

  it('offers nothing in the installed app', () => {
    const win = page(ANDROID, { standalone: true });
    const installer = createInstaller(win);
    offer(win);
    expect(installer.way()).toBeNull();
    expect(installer.installed()).toBe(true);
    expect(createInstaller(page(IPHONE, { appleStandalone: true })).way()).toBeNull();
  });
});
