// How this browser can put the app among the phone's own, listened to outside React: the browser's offer
// may come before the page is drawn.

/** 'prompt': the browser asks by itself, at a tap. 'steps': only by hand, from its menus (iPhone and iPad). */
export type InstallWay = 'prompt' | 'steps';

interface InstallOffer extends Event {
  prompt(): Promise<unknown>;
}

export interface Installer {
  /** null: nothing to offer, or nothing left to install. */
  way(): InstallWay | null;
  /** The page is running as the installed app: no address bar around it. */
  installed(): boolean;
  subscribe(onChange: () => void): () => void;
  /** Never throws. */
  prompt(): Promise<void>;
}

/** An iPad calls itself a Mac: only the touch screen tells them apart. */
export const isIos = ({ userAgent, maxTouchPoints }: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): boolean =>
  /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && maxTouchPoints > 1);

export function createInstaller(win: Window): Installer {
  let offer: InstallOffer | null = null;
  const listeners = new Set<() => void>();
  const set = (next: InstallOffer | null) => {
    offer = next;
    listeners.forEach((onChange) => onChange());
  };
  win.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // no banner: the button is enough
    set(event as InstallOffer);
  });
  win.addEventListener('appinstalled', () => set(null));

  const installed = () =>
    win.matchMedia('(display-mode: standalone)').matches || (win.navigator as { standalone?: boolean }).standalone === true;
  // A page inside another app has no «Aggiungi alla schermata Home»: its name lacks «Safari/»
  const bySteps = isIos(win.navigator) && win.navigator.userAgent.includes('Safari/');

  return {
    way: () => (installed() ? null : offer ? 'prompt' : bySteps ? 'steps' : null),
    installed,
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    async prompt() {
      const current = offer;
      if (!current) return;
      set(null); // an offer is good for one question; after a no the browser may make another
      try {
        await current.prompt();
      } catch {
        // refused by the browser: the site goes on as before
      }
    },
  };
}

/** The one of this page; null outside a browser (the unit tests). */
export const installer: Installer | null = typeof window === 'undefined' ? null : createInstaller(window);
