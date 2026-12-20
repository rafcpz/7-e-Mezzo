# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A pot ("piatto") and betting tracker for the Italian card game Sette e Mezzo. It does not simulate the cards: players play with a real deck and use the app to track the antes, bets against the dealer, and the pot. All UI text is in Italian. The app is a static React 19 + TypeScript + Vite site styled with Tailwind 3 (via PostCSS) and was originally exported from Google AI Studio.

## Commands

- `npm ci`: install the dependencies (`package-lock.json` is committed)
- `npm run dev`: start the Vite dev server
- `npm test`: run the Vitest suite once (`*.test.ts` files next to the code they test)
- `npx vitest run balances.test.ts -t "<test name>"`: run a single test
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
  - `ActiveGame` composes `PlayerStrip` (players and balances), `HandControls` (challenger, bet, "Tutto", actions), `HistoryPanel` and `ExitSummary` (final standings on "Esci"); `ResumeGame` offers the saved game. All of them sit on the felt.
- `tavolo/` is the animated plate. None of it feeds back into the rules: rules, balances, log, saving and undo never read the drawn coins, and the game never waits for animations.
  - `coinPhysics.ts`: custom canvas physics (`CoinWorld`, no physics library). The plate draws at most `MAX_COINS = 40` coins: `drawableCents` and `compact` merge a big pot into fewer, larger coins (same value while it fits).
  - `coinArt.ts`: coins are painted by code (no images), with faces after the real euro coins. `coinSound.ts`: coin sounds with Web Audio.
  - `CoinPlate.tsx`: a full-viewport canvas portal at z-5, drawn outside React. Its rAF loop sleeps when everything is still. Its children (the pot total) sit in a layer at z-6, so no ancestor of the plate may create a stacking context.
  - `plateDirector.ts`: subscribes to the store outside React and turns the `movements` of each new log entry into coin flights, queued in order. Undo and resume only sync the plate to the pot (no flights), and a generation counter drops queued flights of an undone move. `bet.ts` adds coins to the typed bet (`addToBet`). `useWakeLock.ts` keeps the screen on during a game.
- `settings.ts`: sound and motion settings (`auto` / reduced), in `localStorage` under `7-e-mezzo:impostazioni`, separate from the saved game.
- Money display lives in `balances.ts`: `formatEuro`, `formatBalance` (explicit sign, U+2212 minus), `formatAmountInput` and `parseAmount`. Amounts read Italian-style (`1,30 €`) and typed input accepts a comma as well as a dot.
- `balances.ts` holds the pure money logic. Each `GameLog` can carry `movements` (player id + signed amount), and player balances are always derived from the log with `computeBalances`, never stored separately. Every log entry that moves money must carry its movements (built with `anteMovements` / `handMovements` / `collectMovements`), and each euro must be counted once: a sbancato writes two entries, and only the "vince la mano" one carries the movement. Invariant: sum of balances + pot = 0. Amounts typed by the user (ante, bets) go through `validateAmount`: real coins only, so no negatives and at most two decimals.

## Styling

Tailwind generates CSS only for classes found in the `content` globs in `tailwind.config.js` (`index.html`, root-level `*.tsx`, `components/**`, `tavolo/**`). Add any new source folder there, or its classes will be silently dropped. After changing `tailwind.config.js`, restart the dev server: its Tailwind cache can keep serving stale CSS. Fonts are loaded from Google Fonts in `index.html`: Figtree is `sans` (interface text) and Bodoni Moda is `display` (names, big amounts). The billiard felt is `body.panno-biliardo` in `index.css`. Colour tokens in `theme.extend.colors`: `felt`, `felt-deep`, `porcelain`, `gold`, `ink`, `win`, `loss`. The `fade-in` keyframes (used through `animate-[fade-in_...]` arbitrary values) are also defined there.
