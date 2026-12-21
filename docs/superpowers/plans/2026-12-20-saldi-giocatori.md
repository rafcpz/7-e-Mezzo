# Saldi per giocatore Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show each player's running balance during the game and a final ranking when leaving the table.

**Architecture:** Every `GameLog` entry gains an optional `movements` list (player id + signed amount). Pure functions in a new `balances.ts` build those movements for each game event and sum them into balances. `ActiveGame.tsx` attaches movements when it writes logs, renders a "Giocatori" panel from `computeBalances`, and turns the exit modal into a final summary.

**Tech Stack:** React 19, TypeScript, Vite 5, Tailwind 3; Vitest 2 (added in Task 1, first test setup in the repo).

**Spec:** `docs/superpowers/specs/2026-12-20-saldi-giocatori-design.md`

## Global Constraints

- Ante rule unchanged: every player pays the ante, dealer included (house rule).
- Invariant: sum of all balances + pot = 0 at all times (within 0.01).
- Sbancato: challenger gets the whole pot, dealer gets nothing.
- All UI text in Italian. Money shown as the app already does: `€` + `toFixed(2)`, with a `+` / `−` sign for balances.
- Data is still lost on exit (no persistence in this plan); the summary text must say so.
- New root-level `.ts` files only (already in Tailwind `content` globs and `tsconfig` include).

## Review Focus

1. Sbancato writes two log entries ("vince la mano" + "SBANCATO!"): the challenger's +pot must be counted once only → test in Task 1 (`sbancato counts once`), wiring rule in Task 2.
2. Float drift over many hands (e.g. 0.1 + 0.2): balances must be rounded to cents → test in Task 1 (`rounds to cents`).
3. Log entries without `movements` (`info` entries) must be ignored, not crash → test in Task 1 (`ignores logs without movements`).
4. A balance that is approximately zero must show as neutral `€0.00`, never `−€0.00` → `formatBalance` test in Task 1.
5. Ties in the final ranking keep rotation order (stable sort) → test in Task 1 (`ranking is stable on ties`).

---

### Task 1: Pure balance module + Vitest

**Files:**
- Modify: `package.json` (devDependency `vitest@^2.1.9`, script `"test": "vitest run"`), `package-lock.json`
- Modify: `types.ts`
- Create: `balances.ts`
- Test: `balances.test.ts`
- Modify: `CLAUDE.md` (Commands: `npm test`; single test: `npx vitest run balances.test.ts -t "<name>"`; remove "there is no test suite")

**Interfaces:**
- Produces (in `types.ts`):
  - `export interface Movement { playerId: string; amount: number }`
  - `GameLog` gains `movements?: Movement[]`
- Produces (in `balances.ts`):
  - `toCurrency(val: number): number` and `isApproximatelyZero(val: number): boolean` — moved here from `ActiveGame.tsx`, same behavior (`Math.round(val*100)/100`, `Math.abs(val) < 0.01`)
  - `anteMovements(playerIds: string[], ante: number): Movement[]` — one `-ante` per player
  - `handMovements(challengerId: string, amount: number, winner: 'player' | 'dealer'): Movement[]` — `[{challengerId, +amount}]` if player wins, `-amount` if dealer wins
  - `collectMovements(dealerId: string, pot: number): Movement[]` — `[{dealerId, +pot}]`
  - `computeBalances(playerIds: string[], logs: GameLog[]): Record<string, number>` — every id present (0 default), sums rounded with `toCurrency`
  - `rankPlayers<T extends { id: string }>(players: T[], balances: Record<string, number>): T[]` — new array sorted by balance desc, stable on ties
  - `formatBalance(value: number): string` — `"+€1.40"`, `"−€0.60"` (U+2212 minus), `"€0.00"` when `isApproximatelyZero`

- [ ] **Step 1: Install Vitest and add the script**

Run: `npm install -D vitest@^2.1.9` then add `"test": "vitest run"` to `scripts`.
Expected: `package-lock.json` updated, `npx vitest --version` prints `2.1.x`.

- [ ] **Step 2: Write the failing tests in `balances.test.ts`**

Use ids `A`, `B`, `C` and a helper `log(movements?)` that builds a `GameLog` with dummy id/timestamp/message/type.

```ts
it('ante charges everyone, dealer included', () => {
  expect(anteMovements(['A','B','C'], 0.2)).toEqual([
    { playerId: 'A', amount: -0.2 }, { playerId: 'B', amount: -0.2 }, { playerId: 'C', amount: -0.2 }]);
});
it('hand movements', () => {
  expect(handMovements('B', 0.5, 'player')).toEqual([{ playerId: 'B', amount: 0.5 }]);
  expect(handMovements('B', 0.5, 'dealer')).toEqual([{ playerId: 'B', amount: -0.5 }]);
});
it('full bank: balances + pot = 0', () => {
  // ante 0.20 x3 -> pot 0.60; B wins 0.20 -> pot 0.40; C loses 0.30 -> pot 0.70; A (dealer) collects 0.70
  const logs = [log(anteMovements(['A','B','C'],0.2)), log(handMovements('B',0.2,'player')),
                log(handMovements('C',0.3,'dealer')), log(collectMovements('A',0.7))];
  expect(computeBalances(['A','B','C'], logs)).toEqual({ A: 0.5, B: 0, C: -0.5 });
});
it('sbancato counts once', () => {
  // ante -> pot 0.60; B takes the whole pot; the SBANCATO entry carries no movements
  const logs = [log(anteMovements(['A','B','C'],0.2)), log(handMovements('B',0.6,'player')), log()];
  expect(computeBalances(['A','B','C'], logs)).toEqual({ A: -0.2, B: 0.4, C: -0.2 });
});
it('ignores logs without movements', () => {
  expect(computeBalances(['A'], [log()])).toEqual({ A: 0 });
});
it('rounds to cents', () => {
  const logs = [log([{playerId:'A',amount:0.1}]), log([{playerId:'A',amount:0.2}])];
  expect(computeBalances(['A'], logs).A).toBe(0.3);
});
it('ranking is stable on ties', () => {
  const ps = [{id:'A'},{id:'B'},{id:'C'}];
  expect(rankPlayers(ps, {A:0,B:1,C:0}).map(p=>p.id)).toEqual(['B','A','C']);
});
it('formatBalance', () => {
  expect(formatBalance(1.4)).toBe('+€1.40');
  expect(formatBalance(-0.6)).toBe('−€0.60');
  expect(formatBalance(-0.001)).toBe('€0.00');
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL (module `./balances` not found).

- [ ] **Step 4: Add `Movement` / `movements?` to `types.ts` and implement `balances.ts` with the signatures above**

- [ ] **Step 5: Run tests and build**

Run: `npm test && npm run build`
Expected: 8 tests pass; `tsc` and `vite build` succeed.

- [ ] **Step 6: Update `CLAUDE.md` Commands section, then commit**

```bash
git add package.json package-lock.json types.ts balances.ts balances.test.ts CLAUDE.md
git commit -m "Add balance calculation module and Vitest"
```

### Task 2: Record movements in the game and show the "Giocatori" panel

**Files:**
- Modify: `components/ActiveGame.tsx`

**Interfaces:**
- Consumes: everything Task 1 produces from `balances.ts`; `Movement` from `types.ts`.
- Produces: logs written by `ActiveGame` carry `movements` as below; `balances` value (`computeBalances(players.map(p=>p.id), gameState.logs)`) available in render for Task 3.

- [ ] **Step 1: Replace the local `toCurrency` / `isApproximatelyZero` with the imports from `balances.ts`**

- [ ] **Step 2: Attach movements where logs are written**
  - `startRound`: `addLog` gets a 4th param `movements?: Movement[]`; pass `anteMovements(all player ids, gameState.ante)`.
  - `handleTransaction` normal win / dealer win entries: `handMovements(challenger.id, amount, winner)`.
  - `performDealerSwitch('sbancato')`: the "vince la mano contro il banco" entry gets `handMovements(challenger id, finalPot, 'player')`; the "SBANCATO!" entry gets **no** movements. `performDealerSwitch` needs the challenger id: change its signature to `(reason, finalPot, challenger?: { id: string; name: string })`.
  - `performDealerSwitch('collect')`: `collectMovements(currentDealer.id, finalPot)`.

- [ ] **Step 3: Add the "Giocatori" panel**

In the left column, directly under the "Mazziere (Banco)" card: white card titled "Giocatori", one row per player in `gameState.players` order: `Crown` icon (size 16, yellow) on the dealer, name, `formatBalance(balance)` in `font-mono font-bold`, `text-green-600` if > 0, `text-red-600` if < 0, `text-gray-500` if approximately zero.

- [ ] **Step 4: Verify build and tests**

Run: `npm test && npm run build`
Expected: all pass.

- [ ] **Step 5: Verify in the browser**

Run `npm run dev`, then with 3 players (A, B, C; ante 0.20): Raccogli Puntate → all `−€0.20`, pot €0.60. B wins €0.20 → B `€0.00`, pot €0.40. C loses €0.30 → C `−€0.50`, pot €0.70. Chiudi Banco → A `+€0.50`. Check that the balances always add up to minus the pot. Then sbancato: new bank (B dealer), Raccogli → pot €0.60 (A `+€0.30`, B `−€0.20`, C `−€0.70`). A loses €0.10, C loses €0.10 (pot €0.80, giro 2 starts). C bets "Tutto" (€0.80) and wins → A `+€0.20`, B `−€0.20`, C `€0.00`, pot €0.00, bank passes to C.

- [ ] **Step 6: Commit**

```bash
git add components/ActiveGame.tsx
git commit -m "Track per-player balances and show Giocatori panel"
```

### Task 3: Final summary on exit

**Files:**
- Modify: `components/ActiveGame.tsx`

**Interfaces:**
- Consumes: `balances` from Task 2's render scope; `rankPlayers`, `formatBalance`, `isApproximatelyZero` from `balances.ts`.

- [ ] **Step 1: Replace the exit modal body**

Title "Riepilogo della serata". List `rankPlayers(gameState.players, balances)`: position number, name, `formatBalance` with the same colors as Task 2. If `gameState.pot` is not approximately zero, a row "Ancora nel piatto: €X.XX" under the list. Keep the warning: "Se esci ora, il piatto corrente e lo storico della partita andranno persi irreversibilmente." Buttons unchanged ("Annulla" / "Esci"). The modal must scroll if the list is long (`max-h-[60vh] overflow-y-auto` on the list).

- [ ] **Step 2: Verify build, tests and browser**

Run: `npm test && npm run build`, then in `npm run dev` replay Task 2 Step 5's first bank. Press "Esci" before Chiudi Banco (pot €0.70): ranking B `€0.00`, A `−€0.20`, C `−€0.50`, plus "Ancora nel piatto: €0.70". Press "Annulla", Chiudi Banco, "Esci" again: A `+€0.50`, B `€0.00`, C `−€0.50`, no pot row.

- [ ] **Step 3: Commit**

```bash
git add components/ActiveGame.tsx
git commit -m "Show final ranking in exit modal"
```
