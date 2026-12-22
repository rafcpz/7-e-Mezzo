# AGENTS.md

Pot ("piatto") and betting tracker for the Italian card game Sette e Mezzo. Players play with a real deck; the app only tracks antes, bets against the dealer, and the pot. All UI text is in Italian. Static React 19 + TypeScript + Vite + Tailwind 3 app (originally exported from Google AI Studio). `CLAUDE.md` contains the same detailed architecture reference; keep both in sync if you change rules.

## Commands

- `npm ci` — install from the committed `package-lock.json`.
- `npm run dev` — Vite dev server.
- `npm test` — Vitest unit run (`*.test.ts` files sit next to the code they test; `e2e/` is excluded in `vitest.config.ts`).
- `npx vitest run balances.test.ts -t "<test name>"` — run one unit test.
- `npm run test:e2e` — Playwright browser tests in `e2e/` (own Vite server on port 5180; needs `npx playwright install chromium` once, or `PLAYWRIGHT_CHANNEL=chrome`, or `PLAYWRIGHT_CHROMIUM_PATH`: a headless shell for all but `e2e/tavolo.spec.ts`, which needs the full Chromium).
- `npm run build` — `tsc` type-check (noEmit, also checks tests) then `vite build` into `dist/`. There is no linter; this is the verification step.

## Rules and money (easy to break)

- `gameStore.ts` holds all rules in a per-game vanilla Zustand store (`createGameStore`, created once per game in `ActiveGame`). Actions: `collectAntes`, `playHand`, `closeBank`, `undo`. It is the only place that writes `GameState`, and autosaves via a store subscription. `components/ActiveGame.tsx` holds UI state only; `gameState.ts` holds pure helpers (undo snapshots, challenger/giro logic).
- **House rule:** every player pays the ante, dealer included. Do not "fix" this.
- `playHand`: dealer win adds the bet to the pot; player win subtracts it (a win slightly above the pot is clamped; a win more than 0.01 above is rejected); pot reaching ~0 triggers **sbancato** (bank rotates, round ends). A sbancato writes two log entries, and only the "vince la mano" entry carries `movements` — otherwise money is double-counted.
- `closeBank`: dealer collects the pot, bank rotates. Round progress tracks `playersPlayedThisRound`; once all non-dealers have played, `gameRound` increments. "Tutto" is disabled during the dealer's first giro.
- Betting UI (`components/HandControls.tsx`, helpers in `tavolo/bet.ts`): the minimum bet is the ante, or the whole pot when the pot is lower (`minimumBet`, `isAtLeastMinimum`); below it the play buttons are disabled. The 5c and 10c coin buttons stay locked until the bet reaches the minimum. €5 and €10 banknotes exist only as painted/physical pieces (`DENOMS` includes 1000 and 500, `isNote` in `tavolo/coinPhysics.ts`): rules, logs and money remain in cents, and the plate draws at most `MAX_COINS = 40` pieces.
- Money is floats in euros. Always use `toCurrency`, `isApproximatelyZero`, and the movement builders (`anteMovements`, `handMovements`, `collectMovements`) from `balances.ts`. Invariant: `sum(player balances) + pot = 0`; balances are derived from log `movements` by `computeBalances`, never stored.
- `stats.ts` holds the pure end-of-night statistics shown in `ExitSummary` ("Riepilogo della serata"): `computeStats(state)` replays `state.logs` oldest→newest using only `type`, `amount` and `movements` (never message text), returning sbancati per player (a `loss` payout leaving the pot at ~0; the SBANCATO banner has no movements), the biggest win (hand wins and the dealer's `collect`; ties keep the first earned) and the giri held by each dealer (`1 + info entries` per stint along the bank rotation, so the current stint equals `gameRound`). Nothing is stored, so undo stays consistent.
- Every money-moving log entry needs `movements`. User-typed amounts (ante, bets) must pass `validateAmount` (no negatives, max 2 decimals) and accept both comma and dot; display uses Italian format and U+2212 minus.
- Logs are newest-first prepended, never edited or removed. Undo snapshots (`HistoryEntry`) omit `logs` and restore them by `logCount`; each user move records exactly one history entry after validation guards and before mutating state. `undo()` restores state and returns a message.
- `storage.ts` (key `7-e-mezzo:partita`, versioned `SavedGame` v1) and `settings.ts` (key `7-e-mezzo:impostazioni`) validate their own data and must never throw (private mode / corrupted data). "Esci" clears the saved game.
- `tavolo/` is purely visual: coin and banknote physics, painting, sound, and `plateDirector.ts` turning log `movements` into piece flights. Rules/balances/log/undo/save must never read animation state or wait for animations. Undo/load only sync the plate. No ancestor of `CoinPlate` may create a stacking context (its pot-total child at z-6 sits above the z-5 canvas, on the plate's bottom rim so it never covers pieces). `tavolo/gpu/` is the WebGPU drawing of the whole table (shaders in `shaders.js`), loaded only where the device can; the 2D drawing stays as the start and the fallback. Never show the lights' Kelvin values to the user. The table keeps one shape in every phase: `.hand-controls` reserves the keys' height (`--keys` in `index.css`).

## Tailwind / deploy

- Tailwind v4 via `@tailwindcss/vite` (no `tailwind.config.js` / PostCSS config): design tokens and keyframes are in the `@theme` block of `index.css`, classes are discovered automatically from the source files. Custom unlayered CSS in `index.css` wins over Tailwind utilities.
- Deployed to GitHub Pages on push to `main` via `.github/workflows/deploy.yml`; `base: '/7-e-Mezzo/'` in `vite.config.ts`, so never hard-code `/` asset URLs. The bundle is public: never inject secrets at build time.
- Modals/overlays such as `HistoryPanel` and `ExitSummary` render above the animated canvas; check z-index layering when adding UI.
- Responsive layout is in `index.css` (`.game-root`, `.game-layout` with `--plate-size`, `.setup-card`, `.hand-controls`, `.outcome-btn`, `max-height` media queries): single column on phones, plate + controls side by side on tablets/desktops and landscape phones; the player strip is a wrapping grid so no card hides off-screen.
