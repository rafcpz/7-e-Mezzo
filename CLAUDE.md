# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A pot ("piatto") and betting tracker for the Italian card game Sette e Mezzo. It does not simulate the cards: players play with a real deck and use the app to track the antes, bets against the dealer, and the pot. All UI text is in Italian. The app is a static React 19 + TypeScript + Vite site styled with Tailwind 3 (via PostCSS) and was originally exported from Google AI Studio.

## Commands

- `npm ci`: install the dependencies (`package-lock.json` is committed)
- `npm run dev`: start the Vite dev server
- `npm run build`: runs `tsc` (type check only, `noEmit`) and then `vite build` into `dist/`. This is the only check available: there is no linter and no test suite.
- `npm run preview`: serve the built `dist/`

## Deployment

A push to `main` triggers `.github/workflows/deploy.yml`, which builds the app and publishes it to GitHub Pages (Settings → Pages → Source must be "GitHub Actions"). The app is served under `/7-e-Mezzo/` (`base` in `vite.config.ts`), so asset URLs must not be hard-coded to `/`. It is a public static bundle, so never inject secrets at build time (via the vite `define` option or CI env).

## Architecture

- `App.tsx` switches between two views (`GameView.SETUP` / `GameView.PLAY`, defined in `types.ts`). It only holds the player names and the ante passed from the setup view to the game view. Nothing is persisted: leaving the game or reloading the page loses all state.
- `components/GameSetup.tsx` handles the player list (add, edit, drag-to-reorder) and the ante. The list order becomes the dealer rotation order.
- `components/ActiveGame.tsx` holds all the game rules in a single `GameState` object (`useState`), updated with functional `setGameState` calls:
  - `startRound`: every player pays the ante into the pot, **dealer included**. This is the users' house rule (usually €0.20 each): don't "fix" it.
  - `handleTransaction`: a challenger's hand against the dealer. If the dealer wins, the bet goes into the pot; if the challenger wins, the bet is taken out of the pot. If the pot reaches zero, the dealer is **sbancato** and `performDealerSwitch` passes the bank to the next player.
  - `closeBank`: the dealer collects the remaining pot and the bank rotates.
  - `updateRoundProgress`: tracks `playersPlayedThisRound`. Once every non-dealer has played, `gameRound` (the dealer's "giro") increments. The "Tutto" (bet the whole pot) option is disabled during the dealer's first giro.
  - Money is stored in euros as floats. Use the `toCurrency` (round to cents) and `isApproximatelyZero` (0.01 epsilon) helpers for pot arithmetic and comparisons.
  - Logs are prepended (newest first) to `gameState.logs`.

## Styling

Tailwind generates CSS only for classes found in the `content` globs in `tailwind.config.js` (`index.html`, root-level `*.tsx`, `components/**`). Add any new source folder there, or its classes will be silently dropped. Custom fonts (Inter as `sans`, JetBrains Mono as `mono`) and the `fade-in` keyframes (used through `animate-[fade-in_...]` arbitrary values) are defined in `theme.extend` in that file.
