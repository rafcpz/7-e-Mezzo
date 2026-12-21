# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A pot ("piatto") and betting tracker for the Italian card game Sette e Mezzo. It does not simulate the cards: players play with a real deck and use the app to track the antes, bets against the dealer, and the pot. All UI text is in Italian. The app is a static React 19 + TypeScript + Vite site styled with Tailwind 3 (via PostCSS) and was originally exported from Google AI Studio.

## Commands

- `npm ci`: install the dependencies (`package-lock.json` is committed)
- `npm run dev`: start the Vite dev server
- `npm test`: run the Vitest unit suite once (`*.test.ts` files next to the code they test; `e2e/` is excluded in `vitest.config.ts`)
- `npx vitest run balances.test.ts -t "<test name>"`: run a single unit test
- `npm run test:e2e`: run the Playwright browser tests in `e2e/` (starts its own Vite dev server on port 5180; needs `npx playwright install chromium` once, or set `PLAYWRIGHT_CHANNEL=chrome` to use the system Chrome)
- `npm run build`: runs `tsc` (type check only, `noEmit`, also covers the test files) and then `vite build` into `dist/`. There is no linter.
- `npm run preview`: serve the built `dist/`

## Deployment

A push to `main` triggers `.github/workflows/deploy.yml`, which builds the app and publishes it to GitHub Pages (Settings → Pages → Source must be "GitHub Actions"). The app is served under `/7-e-Mezzo/` (`base` in `vite.config.ts`), so asset URLs must not be hard-coded to `/`. It is a public static bundle, so never inject secrets at build time (via the vite `define` option or CI env).

## Architecture

- `App.tsx` switches between two views (`GameView.SETUP` / `GameView.PLAY`, defined in `types.ts`). It holds the current `SavedGame` passed to the game view. The game is auto-saved to `localStorage` (`storage.ts`, key `7-e-mezzo:partita`, versioned `SavedGame`); confirming "Esci" deletes the save.
- `components/GameSetup.tsx` handles the player list (add, edit, drag-to-reorder) and the ante. The list order becomes the dealer rotation order.
- `gameStore.ts` holds all the game rules in a per-game Zustand vanilla store (`createGameStore`, created once per game in `ActiveGame` with `useState`). Its state is `state` (`GameState`) and `history`; the actions are `collectAntes`, `playHand`, `closeBank` and `undo`. Every change is auto-saved through a store subscription that calls `saveGame`:
  - `collectAntes`: every player pays the ante into the pot, **dealer included**. This is the users' house rule (usually €0.20 each): don't "fix" it. Returns the first challenger to propose.
  - `playHand`: a challenger's hand against the dealer. If the dealer wins, the bet goes into the pot; if the challenger wins, the bet is taken out of the pot (a win slightly above the pot is clamped to it). If the pot reaches zero, the dealer is **sbancato** and the bank passes to the next player. Returns the next challenger or an error.
  - `closeBank`: the dealer collects the remaining pot and the bank rotates.
  - Round progress: tracks `playersPlayedThisRound`. Once every non-dealer has played, `gameRound` (the dealer's "giro") increments. The "Tutto" (bet the whole pot) option is disabled during the dealer's first giro.
  - Money is stored in euros as floats. Use the `toCurrency` (round to cents) and `isApproximatelyZero` (0.01 epsilon) helpers from `balances.ts` for money arithmetic and comparisons.
  - Logs are prepended (newest first) to `state.logs`.
  - Undo: every user move records history once, after its validation guards and before changing any state, and `undo()` restores it. Undo snapshots (`gameState.ts`) omit `logs` and rely on logs only ever being prepended, never edited or removed.
- `components/ActiveGame.tsx` keeps only interface state (selected challenger, bet text, error, toast, exit dialog). It reads the store with `useStore` and calls its actions; it holds no rules.
  - `ActiveGame` composes `PlayerStrip` (players and balances), `HandControls` (challenger, bet, "Tutto", actions), `HistoryPanel` and `ExitSummary` (final standings and end-of-night statistics on "Esci"); `ResumeGame` offers the saved game. All of them sit on the felt.
  - Betting buttons in `HandControls`: coins 5c, 10c, 20c, 50c, 1 €, 2 € and banknotes 5 €, 10 €. The minimum bet is the ante (or the whole pot when the pot is lower), from `minimumBet`/`isAtLeastMinimum` in `tavolo/bet.ts`; below it the play buttons are disabled. The 5c and 10c coins stay locked until the bet reaches the minimum (so 25c = 0,20 + 0,05 is built by first reaching the ante).
- `tavolo/` is the animated plate. None of it feeds back into the rules: rules, balances, log, saving and undo never read the drawn pieces, and the game never waits for animations.
  - `coinPhysics.ts`: custom canvas physics (`CoinWorld`, no physics library). It handles euro coins (1c–2 €) and 5 € / 10 € banknotes (real sizes, paper physics: slower fall with flutter, no bounce/wobble, flat landing, no collisions with coins). Money is still cents everywhere; `DENOMS` starts with 1000 and 500 so `toCoins`, change-making and `compact` use notes automatically. The plate draws at most `MAX_COINS = 40` pieces (up to ~400 €): `drawableCents` and `compact` merge a big pot into fewer, larger pieces (same value while it fits).
  - `coinArt.ts`: coins and banknotes are painted by code (no images): coin faces after the real euro coins, notes in 5 € grey-blue and 10 € rose with an arch/bridge motif. `coinSound.ts`: metallic coin sounds and paper rustle/slap sounds with Web Audio.
  - `CoinPlate.tsx`: a full-viewport canvas portal at z-5, drawn outside React. Its rAF loop sleeps when everything is still and redraws on scroll only when the plate moved on screen. Its children (the pot total) sit in a layer at z-6, so no ancestor of the plate may create a stacking context; the pot total is an ivory/gold plaque on the bottom rim of the plate, outside the coin well so it never covers pieces.
  - `plateDirector.ts`: subscribes to the store outside React and turns the `movements` of each new log entry into coin and banknote flights, queued in order. Undo and resume only sync the plate to the pot (no flights), and a generation counter drops queued flights of an undone move. `bet.ts` adds pieces to the typed bet (`addToBet`) and holds the minimum-bet helpers (`minimumBet`, `isAtLeastMinimum`). `useWakeLock.ts` keeps the screen on during a game.
- `settings.ts`: sound and motion settings (`motion` is `auto`, which follows the system's reduced-motion setting, or `full`; plus whether the reduced-motion notice was dismissed), in `localStorage` under `7-e-mezzo:impostazioni`, separate from the saved game.
- Money display lives in `balances.ts`: `formatEuro`, `formatBalance` (explicit sign, U+2212 minus), `formatAmountInput` and `parseAmount`. Amounts read Italian-style (`1,30 €`) and typed input accepts a comma as well as a dot.
- `balances.ts` holds the pure money logic. Each `GameLog` can carry `movements` (player id + signed amount), and player balances are always derived from the log with `computeBalances`, never stored separately. Every log entry that moves money must carry its movements (built with `anteMovements` / `handMovements` / `collectMovements`), and each euro must be counted once: a sbancato writes two entries, and only the "vince la mano" one carries the movement. Invariant: sum of balances + pot = 0. Amounts typed by the user (ante, bets) go through `validateAmount`: real coins only, so no negatives and at most two decimals.
- `stats.ts` holds the pure end-of-night statistics shown in `ExitSummary` ("Riepilogo della serata"): `computeStats(state)` replays `state.logs` oldest→newest using only `type`, `amount` and `movements` (never message text), and returns, per player in table order, the sbancati (positive payout of a `loss` entry that leaves the pot at ~0; the informational SBANCATO banner has no movements and is ignored) and the giri held as dealer (stints of `1 + info entries` along the bank rotation, so the current stint equals `gameRound`), plus the biggest win (hand wins and the dealer's `collect`; ties keep the first earned). Nothing is stored, so undo stays consistent automatically.

## Styling

Tailwind v4 is wired through `@tailwindcss/vite` (in `vite.config.ts`); there is no `tailwind.config.js` or PostCSS config. Design tokens live in the `@theme` block at the top of `index.css` (`--font-sans` Figtree, `--font-display` Bodoni Moda, `--color-felt`, `--color-felt-deep`, `--color-felt-dark`, the light text greens `--color-felt-text` / `-soft` / `-muted` / `-faint` (brightest to faintest; use these instead of hex values), `--color-porcelain`, `--color-gold`, `--color-ink`, `--color-win`, `--color-loss`); the `fade-in` keyframes are also in `index.css`. Tailwind discovers classes automatically from the source files (respecting `.gitignore`); it targets Safari 16.4+, Chrome 111+ and Firefox 128+. Custom CSS in `index.css` is unlayered, so it wins over Tailwind utilities (used for `.game-root` / `.game-layout` with `--plate-size`, `.setup-card`, `.hand-controls`, `.outcome-btn`, the felt `::before` layer and the focus ring). The layout is single column on phones and two columns (plate + controls) on tablets/desktops and landscape phones; the player strip is a wrapping CSS grid (`repeat(auto-fit, minmax(70px, 1fr))`) so no card is ever hidden off-screen. Fonts are self-hosted (`fonts.css` + `public/fonts/*.woff2`, latin and latin-ext, preloaded from `index.html`; no Google Fonts request): Figtree is `sans` (interface text) and Bodoni Moda is `display` (names, big amounts). The billiard felt is a fixed `body.panno-biliardo::before` layer in `index.css` with pre-rendered noise textures in `public/textures/` (no `background-attachment: fixed`, no SVG filters). The `fade-in` keyframes are used through `animate-[fade-in_...]` arbitrary values.
