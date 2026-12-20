# Tavolo realistico Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The game screen becomes a felt table with a porcelain plate where real-looking euro coins fly between the players' cards and the pot, with physics and sound. The game rules move into a Zustand store that the plate listens to.

**Architecture:** There are two releases. **Stage 1** moves every rule of `ActiveGame.tsx` into a per-game Zustand store (`gameStore.ts`, vanilla `createStore`, auto-saved through a subscription). The screen keeps its current look. **Stage 2** moves the coin prototype into `tavolo/` and adds a `PlateDirector` that subscribes to the store outside React. For each new log entry it turns the `movements` into coin flights, and when the log shrinks or is loaded it syncs the plate to the pot. It also rebuilds every screen on the billiard felt, with Italian amounts, settings and the screen wake lock.

**Tech Stack:** React 19, TypeScript, Vite 5, Tailwind 3, Vitest 2 (node environment), zustand 5. Custom canvas physics, no matter-js and no motion.

**Spec:** `docs/superpowers/specs/2026-12-20-tavolo-realistico-design.md`. The visual reference is `prototipi/mockup-tavolo.html`. The coin-face reference is `docs/superpowers/specs/2026-12-20-tavolo-realistico-eurocoin.md`.

## Global Constraints

- All UI text is in Italian. Amounts use the Italian format everywhere: `1,30 €`. Balances read `+1,40 €` / `−0,60 €` / `0,00 €`, where the minus is U+2212 as today.
- House rule: everyone pays the ante, dealer included. The giro control (one hand per player per giro) and "Tutto" disabled during the dealer's first giro stay as they are.
- Money: use `toCurrency` and `isApproximatelyZero`. Typed amounts go through `validateAmount`. Balances always come from `computeBalances`. Invariants: the sum of balances plus the pot is 0, and each euro is counted once (a sbancato writes two entries and only the "vince la mano" one carries the movement).
- Every move records undo history once, after its guards and before changing state. Undo snapshots omit `logs`, and logs are only ever prepended.
- The save stays in `localStorage` through `storage.ts` (key `7-e-mezzo:partita`, strict validation). Do not use zustand's `persist` middleware.
- Settings use their own key, `7-e-mezzo:impostazioni`.
- The game never waits for animations. The animation loop sleeps when everything is still. Undo and resume never fly coins.
- The plate draws at most 40 coins (`MAX_COINS = 40`). Rules, balances, the log, saving and undo never read the drawn coins.
- The site is static under `/7-e-Mezzo/`: no secrets, no third-party images. Coins are painted by code.
- Every new source folder goes in the `content` of `tailwind.config.js`.
- Fonts: Bodoni Moda (names, big amounts) and Figtree (interface text) replace Inter and JetBrains Mono.
- Each stage ends with `npm test` and `npm run build` green. Merging to `main` (which deploys) happens only with the user's explicit OK.

## Review Focus

1. **Undo while coins are flying.** The queue stops, the plate snaps to the restored pot, and no flights from the undone move run later. Test `PlateDirector › undo mid-flight syncs and drops the queue` (Task 7).
2. **Resuming a saved game with money in the pot.** The coins appear already in the plate, with no flights. Test `PlateDirector › start only syncs` (Task 7).
3. **Two hands played before the first animation ends.** Both run in order, and at the end the plate holds the pot. Test `PlateDirector › queues moves made during a flight` (Task 7).
4. **A pot above 40 coins** (many 20c antes, or more than 80 €). The coins compact to at most 40 and keep the same value while it fits; winnings larger than the drawn coins still fly. Tests `compact keeps the value with at most 40 coins` and `compact caps a pot beyond 80 €` (Task 5), and `PlateDirector › takes out more than is drawn` (Task 7).
5. **A comma typed on the Italian numeric keypad.** `0,30` is accepted like `0.30`, a third decimal is rejected, and a bet above the pot is refused. Tests in Task 3 and `addToBet` in Task 9.

---

## Stage 1: store (current look)

### Task 1: Game store with the rules as actions

**Files:**
- Modify `package.json` and `package-lock.json`. First `git checkout -- package.json package-lock.json` to drop the uncommitted matter-js, motion and @types/matter-js, then `npm install zustand@^5.1.0`.
- Delete the user's uncommitted test files `CoinPlateTest.tsx`, `test-piatto.html` and `test-piatto.tsx`. The user approved this. They go now and not at the end because `tsc` checks every `.tsx` and they import the libraries being dropped.
- Create `gameStore.ts`, test `gameStore.test.ts`.

**Interfaces — Produces (in `gameStore.ts`):**
```ts
export type HandResult = { ok: true; nextChallengerId: string } | { ok: false; error: string | null };
export interface GameStoreState {
  state: GameState;
  history: HistoryEntry[];
  collectAntes(): string;      // id of the first challenger to propose; '' and no change if a round is already active
  playHand(challengerId: string, amount: number, winner: 'player' | 'dealer'): HandResult;
  closeBank(): void;           // no change without a current dealer
  undo(): string | null;       // describeUndo message, or null when there is nothing to undo
}
export type GameStore = StoreApi<GameStoreState>;   // from 'zustand/vanilla'
export interface GameStoreOptions { save?: (game: SavedGame) => void; newId?: () => string; now?: () => number }
export function createGameStore(initial: SavedGame, opts?: GameStoreOptions): GameStore;
```
- `save` defaults to `saveGame` from `storage.ts`. It is called once at creation and then on every change, with `{ version: 1, state, history }`.
- `newId` defaults to `crypto.randomUUID`, and `now` defaults to `Date.now`.
- The rules are ported from `ActiveGame.tsx` (`startRound`, `handleTransaction`, `performDealerSwitch`, `updateRoundProgress`, `closeBank`, `handleUndo`). Use the same pure helpers from `gameState.ts` and `balances.ts`, and keep the log messages, types and amounts exactly as today.
- `playHand` guards, in order:
  - an amount that is not finite or is ≤ 0 → `{ ok: false, error: null }`;
  - the player wins more than the pot + 0.01 → `{ ok: false, error: 'Impossibile pagare più del piatto disponibile.' }`;
  - an unknown challenger, or one who already played in this giro → `{ ok: false, error: null }`.
- After the guards, `playHand` rounds the amount with `toCurrency`, records history, and applies the move.
- On success, `playHand` returns `giroAfterHand(...).nextId`, or `''` after a sbancato.

- [ ] **Step 1: Failing tests** in `gameStore.test.ts`.
  - Build a 3-player game with `createGameState(['Anna','Bruno','Carla'], 0.2, seqIds)`.
  - Use `save: vi.fn()`, deterministic `newId` and `now`.
  - Define `bal(s) = computeBalances(ids, s.state.logs)`.
  - Define `zeroSum(s) = isApproximatelyZero(Object.values(bal(s)).reduce((a, b) => a + b, 0) + s.state.pot)`.
```ts
it('collectAntes: everyone pays, dealer included', () => { /* pot 0.6, roundActive, one 'ante' log with 3 movements of -0.2, returns Bruno's id */ });
it('collectAntes twice does nothing the second time', () => { /* returns '', pot still 0.6, history length 1 */ });
it('dealer wins: the bet goes into the pot', () => { /* playHand(Bruno, 0.5, 'dealer') → pot 1.1, log 'Bruno perde. Paga al piatto' with movement -0.5, played [Bruno], nextChallengerId Carla */ });
it('player wins: the bet comes out of the pot', () => { /* playHand(Bruno, 0.4, 'player') → pot 0.2 */ });
it('refuses a win larger than the pot without recording a move', () => { /* error 'Impossibile pagare più del piatto disponibile.', state and history unchanged */ });
it('refuses a challenger who already played', () => { /* ok false, history unchanged */ });
it('sbancato: pot empty, bank passes, only the hand entry moves money', () => { /* win 0.6 → pot 0, dealer Bruno, gameRound 1, two new logs, only 'vince la mano' has movements, nextChallengerId '' */ });
it('completing the giro starts the next one', () => { /* Bruno and Carla play → gameRound 2, info log 'Tutti i giocatori hanno giocato. Inizia il Giro 2 per questo mazziere.' */ });
it('closeBank: the dealer collects and the bank rotates', () => { /* collect log with dealer +pot, pot 0, dealer Bruno */ });
it('undo restores the previous state and reports the move', () => { /* after a hand: undo() → 'Annullato: Bruno perde. Paga al piatto +€0.50', state equals the earlier one, history shorter */ });
it('undo with no history returns null', () => {});
it('each successful move records exactly one undo step', () => {});
it('balances plus pot stay at zero through a whole bank', () => { /* antes, hands, sbancato, closeBank: zeroSum after each */ });
it('saves at creation and after every change', () => { /* save called with { version: 1, state, history } matching the store */ });
```
- [ ] **Step 2:** `npx vitest run gameStore.test.ts` → FAIL (module not found)
- [ ] **Step 3:** Implement `createGameStore`. Write each action with `set` plus pure helpers, not React state. Wire autosave with `store.subscribe`.
- [ ] **Step 4:** `npm test` → all pass. `npm run build` → OK, and the build no longer depends on matter-js or motion.
- [ ] **Step 5:** commit `Move the game rules into a Zustand store` (include the package files and the three deletions)

### Task 2: The game screen uses the store

**Files:** Modify `components/ActiveGame.tsx` and `CLAUDE.md` (Architecture: the rules now live in `gameStore.ts`; `ActiveGame` keeps only interface state).

**Interfaces — Consumes:** Task 1 (`createGameStore`, `GameStoreState`).
- `const [store] = useState(() => createGameStore(initialGame))`.
- Read with `useStore(store, s => s.state)` and `useStore(store, s => s.history)` from `zustand`.
- Remove the `saveGame` effect, `recordMove`, `addLog`, and all the rule functions.
- Interface state stays in the component: selected challenger, bet text, error, toast, exit dialog.
- After `collectAntes` / `playHand`, select the returned id. Show `error` when it is not null. Clear the bet and the error on success, as today. `undo()` sets the toast and re-proposes the challenger exactly as `handleUndo` does now.

- [ ] **Step 1:** Rewire the component. The look and the behaviour must not change.
- [ ] **Step 2:** `npm test` and `npm run build` → green.
- [ ] **Step 3: Browser check** (`npm run dev`). Play a whole bank: collect antes, both outcomes, a refused win larger than the pot, a sbancato, closing the bank and several undos. Reload mid-game: it resumes. "Esci" deletes the save. Balances plus pot read 0 in the exit summary.
- [ ] **Step 4:** commit `Game screen reads and changes the game through the store`
- [ ] **Step 5: End of stage 1.** Push the branch. Ask the user whether to open the PR to `main`; merging deploys. Stage 2 continues on the same branch after the merge.

---

## Stage 2: the table

### Task 3: Italian amounts

**Files:** Modify `balances.ts`, `balances.test.ts`, `gameState.ts` (`describeUndo`), `gameState.test.ts`, `gameStore.ts` (the ante message), `gameStore.test.ts`.

**Interfaces — Produces (in `balances.ts`):**
- `formatEuro(value: number): string`. Rounds to cents. Writes `−` (U+2212) for negatives and a comma for decimals, followed by ` €`. Zero (by `isApproximatelyZero`) is `0,00 €`.
- `formatBalance(value: number): string`. Uses `+` for positives, then `formatEuro`.
- `parseAmount(raw: string): number`. Trims, swaps `,` for `.`, then `parseFloat`. Returns `NaN` when empty or invalid.
- `validateAmount(raw)` now accepts a comma as the decimal separator, with the same rules and messages as before.

New log entries and the undo message use the new format. Entries already saved keep their text.

- [ ] **Step 1: Failing tests**
```ts
expect(formatEuro(1.3)).toBe('1,30 €'); expect(formatEuro(0)).toBe('0,00 €'); expect(formatEuro(-0.6)).toBe('−0,60 €');
expect(formatBalance(1.4)).toBe('+1,40 €'); expect(formatBalance(-0.6)).toBe('−0,60 €'); expect(formatBalance(0.004)).toBe('0,00 €');
expect(parseAmount('0,30')).toBe(0.3); expect(parseAmount(' 1.5 ')).toBe(1.5); expect(parseAmount('')).toBeNaN();
expect(validateAmount('0,30')).toBeNull(); expect(validateAmount('0,305')).toBe('Massimo due decimali (centesimi)');
expect(validateAmount('1,2,3')).toBe('Importo non valido'); expect(validateAmount(',')).toBe('Importo non valido');
// describeUndo: 'Annullato: Bruno perde. Paga al piatto +0,50 €'; ante log: 'Tutti pagano la puntata iniziale (0,20 €)'
```
  Update the existing `formatBalance`, `describeUndo` and store expectations to match.
- [ ] **Step 2:** `npm test` → the new assertions FAIL
- [ ] **Step 3:** Implement. Also switch the current screen's displayed amounts to `formatEuro` / `formatBalance`, and give the bet field `parseAmount` and `inputMode="decimal"` (`type="text"`), so nothing on screen is left in the old format.
- [ ] **Step 4:** `npm test` → pass
- [ ] **Step 5:** commit `Write amounts the Italian way and accept a decimal comma`

### Task 4: Settings

**Files:** Create `settings.ts`, `settings.test.ts`.

**Interfaces — Produces:**
```ts
export const SETTINGS_KEY = '7-e-mezzo:impostazioni';
export interface Settings { sound: boolean; motion: 'auto' | 'full' }   // 'auto' follows prefers-reduced-motion
export const DEFAULT_SETTINGS: Settings = { sound: true, motion: 'auto' };
export function loadSettings(storage?: Pick<Storage, 'getItem'>): Settings;   // never throws; bad data → defaults
export function saveSettings(s: Settings, storage?: Pick<Storage, 'setItem'>): void;   // never throws
export function useSettings(): [Settings, (patch: Partial<Settings>) => void];       // React state + saveSettings
```
Default the storage the way `storage.ts` does, because touching `localStorage` can throw.

- [ ] **Step 1: Failing tests:** defaults when nothing is saved; round-trip; defaults for invalid JSON or wrong types (for example `{ sound: 'yes' }`); a storage that throws → defaults and no throw.
- [ ] **Step 2:** `npx vitest run settings.test.ts` → FAIL
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → pass
- [ ] **Step 5:** commit `Remember sound and animation settings on the device`

### Task 5: Coin modules in the app, capped at 40 coins

**Files:**
- `git mv` `prototipi/coinPhysics.ts`, `coinPhysics.test.ts`, `coinArt.ts`, `coinSound.ts` and `CoinPlate.tsx` into `tavolo/`.
- Change the imports in `prototipi/piatto.tsx` to `../tavolo/...`. The test page stays until Task 11.
- Add `"./tavolo/**/*.{ts,tsx}"` to the `content` of `tailwind.config.js`.
- Modify `tavolo/coinPhysics.ts`, `tavolo/coinPhysics.test.ts` and `tavolo/CoinPlate.tsx`.

**Interfaces — Produces (in `tavolo/coinPhysics.ts`):**
- `export const MAX_COINS = 40`. `toCoins(cents, max = MAX_COINS)` is unchanged.
- `drawableCents(cents: number, max = MAX_COINS): number`: the value of `toCoins(cents, max)`, which is what a full plate can show.
- `CoinWorld.compact(max = MAX_COINS): void`. While more than `max` coins are at rest in the pile, it merges the smallest resting coins into fewer, bigger ones: it takes the smallest coins until `toCoins(their sum)` needs fewer coins than were taken, then puts those coins where the taken ones lay, with no flight. When no merge can reduce the count (all 2 € coins), it removes the smallest extra coins. Flying coins are never touched.

**`CoinPlateHandle` changes (in `tavolo/CoinPlate.tsx`):**
- `sync(cents)` aligns the pile to `drawableCents(cents)` and then calls `compact()`.
- `throwIn` calls `compact()` once its coins have landed.
- `takeOut(cents, to)` takes at most what is drawn: `takeFromPile(Math.min(cents, pileCents))`.
- `clear` is no longer used by the app but can stay.

- [ ] **Step 1: Failing tests** (seeded rng as in the existing file)
```ts
it('drawableCents shows everything up to 40 coins', () => { expect(drawableCents(130)).toBe(130); expect(drawableCents(10000)).toBe(8000); });
it('compact keeps the value with at most 40 coins', () => { /* place 60×20 → compact() → ≤ 40 coins, pileCents 1200 */ });
it('compact caps a pot beyond 80 €', () => { /* place 45×200 → compact() → 40 coins, pileCents 8000 */ });
it('compact leaves a small pile alone', () => { /* place [20,20,50] → same coins */ });
```
- [ ] **Step 2:** `npx vitest run tavolo/coinPhysics.test.ts` → FAIL
- [ ] **Step 3:** Implement `drawableCents`, `compact` and the `CoinPlate` changes.
- [ ] **Step 4:** `npm test` and `npm run build` → green. On the test page, throw 50 antes of 20c: never more than 40 coins, and the pot amount and the coins still agree.
- [ ] **Step 5:** commit `Move the coin plate into the app and keep it within 40 coins`

### Task 6: Coin faces

**Files:** Modify `tavolo/coinArt.ts` (`paintCoin` front side, the rim, and `LOOK`).

These are the decisions from the spec. Coordinates are in the reference SVG's 0–100 box; scale them by `R / 48`, centred.
- Dark numeral on the left, no relief, flat fill. Colour per metal from the reference: 2 € `#4A3B09`, 1 € `#323F4B`, Nordic gold `#4D3B06`, copper `#3D1907`. Size 42 for one character and smaller for two, chosen so that "50"/"20"/"10" never touch the C of CENT.
- Three vertical lines at x 63 / 68 / 73 (y 22–78, 19–81, 22–78), stroke 1, colour as the text at opacity 0.22.
- The unit word (`EURO` / `CENT`, a single word, as in the reference) centred at x 71, y 53, size 8.5, weight 800, letter-spacing 0.5.
- 12 stars on radius 41.5, colour as the text at opacity 0.75, hidden where the numeral is (x < 24 and 28 < y < 72).
- No lighting painted into the face: no diagonal gradient and no reflection ellipse. The light comes only from `paintRig`.
- The relief rim stays the metal's colour, built from `lo`/`base` with a dark inner edge. No white highlight, so gold and copper coins no longer look silver.
- The back (Italian side) is unchanged.

- [ ] **Step 1:** Repaint. Open `prototipi/piatto.html` (`npm run dev`) and put a coin of every value in the plate.
- [ ] **Step 2:** Screenshot the plate and the bet coins (`coinImage`) next to the reference rendered from `…-eurocoin.md`. Check the layout matches and that no two-digit value shows "50ENT".
- [ ] **Step 3:** Send the screenshot to the user. Their OK is needed before the commit, because the look is theirs.
- [ ] **Step 4:** `npm test` → pass. commit `Paint the coin faces with the layout of the user's EuroCoin`

### Task 7: PlateDirector (the log drives the coins)

**Files:** Create `tavolo/plateDirector.ts`, test `tavolo/plateDirector.test.ts`.

**Interfaces — Produces:**
```ts
export type PlateStep = { kind: 'in' | 'out'; playerId: string; cents: number };
/** Coin flights for the entries added since `prev`, one group per entry, oldest first; 'sync' when the log did not just grow (undo, load). */
export function flightsSince(prev: GameLog[], next: GameLog[]): PlateStep[][] | 'sync';
export interface DirectorHooks {
  cardFor(playerId: string): Element | null;
  reveal?(playerId: string): Promise<void>;          // scroll the card into view before coins fly to it
  celebrate?(playerId: string, cents: number): void; // pulse + "+0,50 €" floater when coins arrive
  stagger?: number;                                  // ms between coins of one entry, default 110
}
export class PlateDirector {
  constructor(plate: CoinPlateHandle, hooks: DirectorHooks);
  start(game: { logs: GameLog[]; pot: number }): void;   // plate.sync(pot) only
  update(game: { logs: GameLog[]; pot: number }): void;  // queue flights or sync
  idle(): Promise<void>;                                 // resolves when the queue is empty (tests)
  dispose(): void;                                       // later steps never touch the plate
}
```
**Rule (`flightsSince`):**
- `next` must be `prev` with entries prepended: `next.length >= prev.length` and, when `prev` is not empty, `next[next.length - prev.length].id === prev[0].id`. Otherwise the result is `'sync'`. No new entries means `[]`.
- The new entries are taken oldest first. For each movement, a negative amount becomes `in` (the player pays) and a positive one becomes `out` (the player takes), with `cents = Math.round(|amount| × 100)`. Entries without movements give no group.

**Queue:**
- Groups run one after another. Inside a group, step *i* starts after *i* × `stagger` ms: `in` → `plate.throwIn(cents, cardFor(id))`; `out` → `await reveal?.(id)`, then `plate.takeOut(cents, cardFor(id))`, then `celebrate?.(id, cents)`.
- `'sync'` empties the queue, invalidates the running group with a generation counter, and calls `plate.sync(potCents)`.
- When the queue drains, call `plate.sync(potCents)` with the latest pot as the safety check.

- [ ] **Step 1: Failing tests.** Use a fake `CoinPlateHandle` that records calls and lets the test resolve promises, plus `stagger: 0`.
```ts
it('flightsSince: ante → one group of "in" per player', ...);
it('flightsSince: hand lost → in, hand won → out, closeBank → out to the dealer', ...);
it('flightsSince: sbancato → one out group (the info entry has no movements)', ...);
it('flightsSince: shorter or replaced log → sync', ...);
it('start only syncs', ...);                                   // Review Focus 2
it('queues moves made during a flight', ...);                  // Review Focus 3: second group starts after the first resolves; final sync(pot)
it('undo mid-flight syncs and drops the queue', ...);          // Review Focus 1: sync(restored pot), the pending group never runs
it('takes out more than is drawn', ...);                       // Review Focus 4: takeOut(cents) called with the full amount, then sync(pot)
it('dispose stops further plate calls', ...);
```
- [ ] **Step 2:** `npx vitest run tavolo/plateDirector.test.ts` → FAIL
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → pass
- [ ] **Step 5:** commit `Drive the coin plate from the game log`

### Task 8: Felt, fonts and colours

**Files:** Modify `index.html`, `index.css`, `tailwind.config.js` and `App.tsx` (background).
- **Fonts:** replace the Google Fonts link with the mockup's (line 10: Bodoni Moda opsz 6..96 at 500/700, Figtree 400–700). The Tailwind theme sets `sans` to Figtree and adds `display` for Bodoni Moda. Remove `mono`, and use `tabular-nums` where digits must line up.
- **Colours:** add the mockup tokens (lines 13–20) to Tailwind `colors`: `porcelain #F8F8F5`, `gold #C9A445`, `ink #1A2620`, `win #9FE0B0`, `loss #FFB4A8`, plus the felt greens.
- **Felt:** copy `body.panno-biliardo` from the mockup (line 137) into `index.css` unchanged: the 3× grain tile at 256 px, the mottling as one `cover` image, the lamp and the vignette, with `background-attachment: fixed`. Apply it to `<body>`, and remove App's dotted background.
- [ ] **Step 1:** Implement.
- [ ] **Step 2:** `npm run build` → OK. In the browser, the felt matches the mockup on a phone-sized view (375×812): no tiles and no seams.
- [ ] **Step 3:** commit `Billiard felt and the table's fonts and colours`

### Task 9: The new game screen

**Files:**
- Rewrite `components/ActiveGame.tsx`. It composes the parts below and owns the menu, the toast and the store.
- Create `components/PlayerStrip.tsx`, `components/HandControls.tsx`, `components/HistoryPanel.tsx`, `components/ExitSummary.tsx`.
- Create `tavolo/bet.ts` + `tavolo/bet.test.ts`, and `tavolo/useWakeLock.ts`.

**Interfaces — Produces:**
- `addToBet(bet: string, euros: number): string` (in `tavolo/bet.ts`): `parseAmount(bet)` (NaN counts as 0) + `euros`, then `toCurrency`, written with a comma (`'0,70'`).
- `useWakeLock(active: boolean): void`:
  - requests `navigator.wakeLock.request('screen')` while `active` and the document is visible;
  - requests it again on `visibilitychange` back to visible;
  - releases it on unmount;
  - does nothing (and never throws) when the browser has no wake lock.
- `PlayerStrip` registers each card element by player id (`cardRef(id, el)`) for `DirectorHooks.cardFor`. It provides `reveal` (scroll the card into view when it is outside the strip) and `celebrate` (the mockup's `got` pulse and `+… €` floater).

**Layout** (top to bottom), following the mockup, in a phone-width column (`max-w-[440px] mx-auto`) on every screen size:
- **Bar:** Esci, `Giro 2, ante 0,20 €`, sound button, menu (Storico, Animazioni: "Come il sistema" / "Sempre"), Annulla (disabled without history).
- **Plate:** `CoinPlate` with the pot in Bodoni on the porcelain, then `Banco: <nome>`.
- **Player strip:** name, coloured balance (`formatBalance`), ✓ for who played in the giro, a gold ring on the dealer. It scrolls sideways.
- **Bottom, round not active:** the wide button `Raccogli le puntate (<formatEuro(players × ante)>)`.
- **Bottom, round active:**
  - `Chi gioca`: name chips; those who played are disabled with ✓; the proposed challenger is preselected.
  - `Puntata` with the big amount.
  - Coins 20c / 50c / 1 € / 2 € (`coinImage`) that add to the bet through `addToBet`. A coin is disabled when the sum would exceed the pot. Tapping the amount clears the bet.
  - `Ante`, `Piatto − ante`, `Tutto` set the bet to that figure, with today's disable rules (Tutto off when `gameRound === 1`).
  - `Altro` opens a text field (`inputMode="decimal"`, `validateAmount`, error shown below as today).
  - `Vince il banco` / `Vince <nome>`.
  - The link `Chiudi banco e passa il mazzo`.
- **Reduced motion:** when the setting is "auto" and the system reduces motion, show a notice with `Mostra le animazioni comunque`, which sets the setting to `'full'`. Copy the wording from `prototipi/piatto.tsx`.
- **History:** today's log list in a panel opened from the menu. Amounts are shown with a sign: `−` for `loss`, `+` otherwise.
- **ExitSummary:** today's ranking and "Ancora nel piatto" in the new style, same text and behaviour.
- **Wiring:**
  - in a `useEffect`, `new PlateDirector(plateRef.current, hooks)`, `start(store.getState().state)`, `store.subscribe(s => director.update(s.state))`;
  - cleanup unsubscribes and calls `dispose()`, which is safe under StrictMode;
  - `CoinPlate` gets `sound={settings.sound}` and `motion={settings.motion}`;
  - `useWakeLock(true)` while the screen is mounted.

- [ ] **Step 1: Failing tests:** `addToBet('', 0.2) === '0,20'`, `addToBet('0,20', 0.5) === '0,70'`, `addToBet('1,1', 0.2) === '1,30'`, `addToBet('abc', 0.2) === '0,20'`.
- [ ] **Step 2:** `npx vitest run tavolo/bet.test.ts` → FAIL. Implement → pass.
- [ ] **Step 3:** Build the screen and its parts.
- [ ] **Step 4:** `npm test` and `npm run build` → green.
- [ ] **Step 5: Browser check** on a 375×812 view, with the system's reduced motion both on and off:
  - antes fly from every card, dealer included;
  - a lost hand flies in, a won hand flies out to the card, which scrolls into view and pulses;
  - sbancato and closing the bank fly to the right player;
  - two quick hands queue;
  - undo mid-flight snaps the plate to the pot;
  - reloading shows the coins already in the plate;
  - with nothing moving there are no animation frames (Performance panel, or count `requestAnimationFrame` calls);
  - the sound toggle and the animation setting survive a reload;
  - the history panel and "Esci" work.
- [ ] **Step 6:** commit `Table game screen with flying coins, thumb controls and settings`

### Task 10: The other screens

**Files:** Modify `components/GameSetup.tsx`, `components/ResumeGame.tsx`.
- Use the felt, porcelain cards, Bodoni for names and amounts, Figtree for text, Italian amounts, and the same phone-width column. The behaviour does not change.
- The ante field gets `inputMode="decimal"`, `type="text"` and `parseAmount`, so a comma works.
- Drag-to-reorder, add, edit, resume and new game keep working as today.
- [ ] **Step 1:** Restyle.
- [ ] **Step 2:** `npm test` and `npm run build` → green. In the browser: set up a game with a `0,20` ante typed with a comma, reorder players, start, reload, resume, exit.
- [ ] **Step 3:** commit `Setup and resume screens on the table`

### Task 11: Cleanup and release

**Files:**
- Delete `prototipi/`, and remove its line from `tailwind.config.js`.
- Modify `CLAUDE.md`:
  - Architecture: `gameStore.ts`, `tavolo/` (physics, art, sound, plate, director), `settings.ts`, wake lock;
  - Styling: the fonts, the felt in `index.css`, the colour tokens, `tavolo/` in `content`.
- Check `README.md` for mentions of the old fonts or screens.
- [ ] **Step 1:** Delete and update. `grep -r "prototipi\|Inter\|JetBrains" --include=*.{ts,tsx,js,html,css,md} .` (excluding `node_modules`, `dist`, `docs/`) → nothing.
- [ ] **Step 2:** `npm test` and `npm run build` → green. Check the gzip JS size in the build output and report it (it was 79 KB; zustand adds about 1 KB).
- [ ] **Step 3:** commit `Remove the prototype and document the table`
- [ ] **Step 4: End of stage 2.** Push the branch. Ask the user whether to open the PR to `main`.
