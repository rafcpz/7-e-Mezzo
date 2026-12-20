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
- `components/ActiveGame.tsx` holds all the game rules in a single `GameState` object (`useState`), updated with functional `setGameState` calls:
  - `startRound`: every player pays the ante into the pot, **dealer included**. This is the users' house rule (usually €0.20 each): don't "fix" it.
  - `handleTransaction`: a challenger's hand against the dealer. If the dealer wins, the bet goes into the pot; if the challenger wins, the bet is taken out of the pot. If the pot reaches zero, the dealer is **sbancato** and `performDealerSwitch` passes the bank to the next player.
  - `closeBank`: the dealer collects the remaining pot and the bank rotates.
  - `updateRoundProgress`: tracks `playersPlayedThisRound`. Once every non-dealer has played, `gameRound` (the dealer's "giro") increments. The "Tutto" (bet the whole pot) option is disabled during the dealer's first giro.
  - Money is stored in euros as floats. Use the `toCurrency` (round to cents) and `isApproximatelyZero` (0.01 epsilon) helpers from `balances.ts` for money arithmetic and comparisons.
  - Logs are prepended (newest first) to `gameState.logs`.
  - Undo: every user move must call `recordMove()` once, after its validation guards and before changing any state. Undo snapshots (`gameState.ts`) omit `logs` and rely on logs only ever being prepended, never edited or removed.
- `balances.ts` holds the pure money logic. Each `GameLog` can carry `movements` (player id + signed amount), and player balances are always derived from the log with `computeBalances`, never stored separately. Every log entry that moves money must carry its movements (built with `anteMovements` / `handMovements` / `collectMovements`), and each euro must be counted once: a sbancato writes two entries, and only the "vince la mano" one carries the movement. Invariant: sum of balances + pot = 0. Amounts typed by the user (ante, bets) go through `validateAmount`: real coins only, so no negatives and at most two decimals.

## Styling

Tailwind generates CSS only for classes found in the `content` globs in `tailwind.config.js` (`index.html`, root-level `*.tsx`, `components/**`). Add any new source folder there, or its classes will be silently dropped. Custom fonts (Inter as `sans`, JetBrains Mono as `mono`) and the `fade-in` keyframes (used through `animate-[fade-in_...]` arbitrary values) are defined in `theme.extend` in that file.
