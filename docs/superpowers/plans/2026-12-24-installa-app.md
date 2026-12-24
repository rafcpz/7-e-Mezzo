# «Installa l'app»: piano

> Si esegue nella stessa sessione (superpowers:executing-plans), un compito alla volta, test prima del codice.

**Goal:** installare «7 e Mezzo» dal sito, con un pulsante nella preparazione.

**Architecture:** manifesto e icone in `public/` (finiscono da soli nella copia senza rete); `install/install.ts` ascolta il
browser fuori da React e dice come si può installare; `components/InstallApp.tsx` è il pulsante con il pannello per iPhone.

**Spec:** `docs/superpowers/specs/2026-12-24-installa-app-design.md`

## Vincoli

- Nessuna dipendenza nuova, nessun indirizzo che parta da `/`: l'app sta sotto `/7-e-Mezzo/`.
- Controlli di almeno 44px, testi in italiano.

## Review Focus

- `beforeinstallprompt` arriva prima che React monti: il pulsante deve esserci lo stesso.
- Doppio tocco: `prompt()` si può chiamare una volta sola per evento.
- iPad, che si presenta come un Mac: deve avere i passi per iPhone; un Mac vero no.
- Pagina aperta dentro un'altra app su iPhone (senza `Safari/` nel nome del browser): niente pulsante.
- Link di una partita finita aperto nell'app installata: si deve poter uscire.

## Compiti

1. **Manifesto e icone.** `public/manifest.webmanifest`, `public/icons/` (192, 512, 512 maskable, 180 per Apple), `index.html`.
   Test `install/manifest.test.ts`: indirizzi relativi, `standalone`, file presenti e delle misure dichiarate.
2. **Come si installa.** `install/install.ts`: `isIos(nav)`, `isInstalled(win)`, `createInstaller(win)` →
   `{ way(): 'prompt' | 'steps' | null, subscribe(fn), prompt(): Promise<void> }`, e `installer`, uno per pagina, importato da
   `index.tsx` prima di React. Test `install/install.test.ts` con una finestra finta.
3. **Schermate.** `components/InstallApp.tsx` in `GameSetup`; «Vai alla schermata iniziale» in `WatchView`.
4. **Prove nel browser** (`e2e/installa.spec.ts`: pulsante, pannello, partita salvata, link, manifesto accettato da Chromium
   sulla versione compilata), `CLAUDE.md`, verifiche finali.
