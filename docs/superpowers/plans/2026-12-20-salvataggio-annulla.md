# Salvataggio e Annulla Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Auto-save the game on the device, offer to resume it on reopening, and let players undo any number of moves.

**Architecture:** A pure module `gameState.ts` creates the initial `GameState` and manages an undo stack of snapshots (state without `logs` + log count, since logs are only ever prepended). A small `storage.ts` reads/writes one versioned `SavedGame` in `localStorage`, failing silently. `ActiveGame` receives a `SavedGame`, pushes a snapshot before every move, saves on every change and offers "Annulla"; `App` shows a resume screen when a save exists.

**Tech Stack:** React 19, TypeScript, Vite 5, Tailwind 3, Vitest 2 (node environment: tests inject a fake storage).

**Spec:** `docs/superpowers/specs/2026-12-20-salvataggio-annulla-design.md`

## Global Constraints

- Undo stack keeps at most 200 moves.
- Save failures (storage full, private mode, no `localStorage`) never break the game; unreadable or unknown-version data is ignored and removed.
- "Nuova partita" over an existing save asks for confirmation first.
- Confirming "Esci" ends the evening and deletes the save; the warning text says so.
- After undo: sum of balances + pot = 0 still holds (restored state is exactly the pre-move state).
- All UI text in Italian; money shown as the app already does (`€` + `toFixed(2)`).
- New files at root or in `components/` (Tailwind `content` globs).

## Review Focus

1. Undo across a dealer change (sbancato or "Chiudi Banco") must restore the previous dealer, pot, giro and balances → unit test `undo restores the exact previous state` in Task 1 + browser check in Task 3.
2. Undo after a page reload must still work (history is saved with the game) → browser check in Task 4.
3. Corrupted or old-format saved data must not crash the app → tests in Task 2.
4. `localStorage` throwing on write (full / private mode) must not break play → test in Task 2.
5. Undo pressed when there is nothing to undo must do nothing → test `undo on empty history returns null` in Task 1; button disabled in Task 3.

---

### Task 1: Pure game-state and undo module

**Files:**
- Modify: `types.ts`
- Create: `gameState.ts`
- Test: `gameState.test.ts`

**Interfaces:**
- Consumes: `toCurrency` from `balances.ts`; `GameState` from `types.ts`.
- Produces (in `types.ts`):
  - `export interface HistoryEntry { state: Omit<GameState, 'logs'>; logCount: number }`
  - `export interface SavedGame { version: 1; state: GameState; history: HistoryEntry[] }`
- Produces (in `gameState.ts`):
  - `export const UNDO_LIMIT = 200`
  - `createGameState(names: string[], ante: number, newId: () => string = () => crypto.randomUUID()): GameState` — first player is dealer (`isDealer`, `currentDealerId` set), `ante: toCurrency(ante)`, pot 0, `roundActive: false`, `gameRound: 1`, empty `logs` / `playersPlayedThisRound`, `roundsPlayed: 0`
  - `pushHistory(history: HistoryEntry[], state: GameState, limit: number = UNDO_LIMIT): HistoryEntry[]` — new array with the snapshot appended, oldest dropped beyond `limit`
  - `undo(history: HistoryEntry[], current: GameState): { state: GameState; history: HistoryEntry[] } | null` — restores the last entry; logs = the last `logCount` entries of `current.logs` (`current.logs.slice(current.logs.length - logCount)`)
  - `describeUndo(current: GameState, restored: GameState): string` — the oldest log entry the move added (`current.logs[added - 1]`, `added = current.logs.length - restored.logs.length`): `"Annullato: <message>"` plus `" +€x.xx"` / `" −€x.xx"` (U+2212) when it has an `amount`; `"Annullato"` when no entry was added

- [ ] **Step 1: Write the failing tests in `gameState.test.ts`**

Use `let i = 0; const ids = () => \`p${i++}\`` (reset in `beforeEach`) and a helper `withMove(state, pot, message, amount)` that returns `{ ...state, pot, roundActive: true, logs: [{ id: 'l' + state.logs.length, timestamp: 0, message, type: 'win', amount }, ...state.logs] }`.

```ts
it('creates a game with the first player as dealer', () => {
  const s = createGameState(['Anna', 'Bruno'], 0.2, ids);
  expect(s.players.map(p => [p.id, p.name, p.isDealer])).toEqual([['p0','Anna',true],['p1','Bruno',false]]);
  expect(s.currentDealerId).toBe('p0');
  expect(s).toMatchObject({ pot: 0, ante: 0.2, roundActive: false, gameRound: 1, logs: [], playersPlayedThisRound: [] });
});
it('undo restores the exact previous state', () => {
  const s0 = createGameState(['A','B','C'], 0.2, ids);
  const s1 = withMove(s0, 0.6, 'Tutti pagano', 0.6);
  const h1 = pushHistory([], s0);
  const s2 = { ...withMove(s1, 0, 'B vince', -0.6), currentDealerId: 'p1' };
  const h2 = pushHistory(h1, s1);
  const r = undo(h2, s2)!;
  expect(r.state).toEqual(s1);
  expect(r.history).toEqual(h1);
  expect(undo(r.history, r.state)!.state).toEqual(s0);
});
it('undo on empty history returns null', () => {
  expect(undo([], createGameState(['A','B'], 0.2, ids))).toBeNull();
});
it('history keeps at most the limit', () => {
  let h: HistoryEntry[] = [];
  const s = createGameState(['A','B'], 0.2, ids);
  for (let n = 0; n < 201; n++) h = pushHistory(h, { ...s, pot: n });
  expect(h).toHaveLength(200);
  expect(h[0].state.pot).toBe(1);
});
it('snapshots do not store the logs', () => {
  const s = withMove(createGameState(['A','B'], 0.2, ids), 0.4, 'x', 0.4);
  expect(pushHistory([], s)[0]).toEqual({ state: expect.not.objectContaining({ logs: expect.anything() }), logCount: 1 });
});
it('describes the undone move', () => {
  const s0 = createGameState(['A','B'], 0.2, ids);
  const s1 = withMove(s0, 0.4, 'Tutti pagano la puntata iniziale (€0.20)', 0.4);
  expect(describeUndo(s1, s0)).toBe('Annullato: Tutti pagano la puntata iniziale (€0.20) +€0.40');
  const s2 = withMove(withMove(s1, 0.2, 'B vince la mano contro il banco', -0.2), 0.2, 'Giro 2', undefined);
  expect(describeUndo(s2, s1)).toBe('Annullato: B vince la mano contro il banco −€0.20');
  expect(describeUndo(s0, s0)).toBe('Annullato');
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run gameState.test.ts`
Expected: FAIL (cannot load `./gameState`).

- [ ] **Step 3: Add `HistoryEntry` / `SavedGame` to `types.ts` and implement `gameState.ts` with the signatures above**

- [ ] **Step 4: Run the suite**

Run: `npm test`
Expected: all tests pass (14 existing + 6 new).

- [ ] **Step 5: Commit**

```bash
git add types.ts gameState.ts gameState.test.ts
git commit -m "Add game state creation and undo history module"
```

### Task 2: Saving to the device

**Files:**
- Create: `storage.ts`
- Test: `storage.test.ts`

**Interfaces:**
- Consumes: `SavedGame` from `types.ts`; `createGameState` from `gameState.ts` (tests only).
- Produces (in `storage.ts`):
  - `export const STORAGE_KEY = '7-e-mezzo:partita'`
  - `type GameStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>`
  - `loadGame(storage: GameStorage | undefined = globalThis.localStorage): SavedGame | null` — `null` when missing; removes the key and returns `null` when JSON is invalid, `version !== 1`, or `state.players` / `state.logs` / `history` are not arrays; never throws
  - `saveGame(game: SavedGame, storage = globalThis.localStorage): void` — never throws
  - `clearGame(storage = globalThis.localStorage): void` — never throws

- [ ] **Step 1: Write the failing tests in `storage.test.ts`**

Fake storage: `const fake = () => { const m = new Map<string,string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }; }`. `game` = `{ version: 1, state: createGameState(['A','B'], 0.2), history: [] }`.

```ts
it('saves and loads a game', () => { const s = fake(); saveGame(game, s); expect(loadGame(s)).toEqual(game); });
it('returns null when nothing is saved', () => { expect(loadGame(fake())).toBeNull(); });
it('clears the saved game', () => { const s = fake(); saveGame(game, s); clearGame(s); expect(loadGame(s)).toBeNull(); });
it('ignores and removes unreadable data', () => {
  const s = fake(); s.setItem(STORAGE_KEY, '{not json'); expect(loadGame(s)).toBeNull(); expect(s.m.has(STORAGE_KEY)).toBe(false);
});
it('ignores and removes an unknown version', () => {
  const s = fake(); s.setItem(STORAGE_KEY, JSON.stringify({ ...game, version: 2 })); expect(loadGame(s)).toBeNull(); expect(s.m.has(STORAGE_KEY)).toBe(false);
});
it('does not throw when storage is full or missing', () => {
  const full = { ...fake(), setItem: () => { throw new Error('QuotaExceededError'); } };
  expect(() => saveGame(game, full)).not.toThrow();
  expect(loadGame(undefined)).toBeNull();
  expect(() => saveGame(game, undefined)).not.toThrow();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run storage.test.ts`
Expected: FAIL (cannot load `./storage`).

- [ ] **Step 3: Implement `storage.ts` with the signatures above**

- [ ] **Step 4: Run the suite**

Run: `npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add storage.ts storage.test.ts
git commit -m "Add saving the game to device storage"
```

### Task 3: Undo button, auto-save and new exit behaviour in the game

**Files:**
- Modify: `components/ActiveGame.tsx`, `App.tsx`, `CLAUDE.md`

**Interfaces:**
- Consumes: Task 1 (`createGameState`, `pushHistory`, `undo`, `describeUndo`), Task 2 (`saveGame`, `clearGame`), `SavedGame`.
- Produces: `ActiveGame` props become `{ initialGame: SavedGame; onExit: () => void }`. `App` keeps `const [game, setGame] = useState<SavedGame | null>(null)` passed as `initialGame`; Task 4 sets it from a loaded save.

- [ ] **Step 1: `ActiveGame` state from `initialGame`**

`gameState` initialised from `initialGame.state`, new `history` state from `initialGame.history`. Remove `initialPlayers` / `anteAmount` props, the inline initial state and the "Initialize first dealer" `useEffect` (`createGameState` sets the dealer).

- [ ] **Step 2: Record every move**

`recordMove = () => setHistory(h => pushHistory(h, gameState))`, called once per user move, after its validation guards and before any state change: in `startRound`, in `handleTransaction` (after the `challenger` lookup; covers the sbancato path), in `closeBank`.

- [ ] **Step 3: Auto-save**

`useEffect(() => saveGame({ version: 1, state: gameState, history }), [gameState, history])`.

- [ ] **Step 4: Undo**

`handleUndo`: `const r = undo(history, gameState); if (!r) return;` then set state and history from `r`, `setToast(describeUndo(gameState, r.state))`, clear `betAmount`, `errorMsg` and `selectedChallengerId` (the player re-selects the challenger after an undo). Header button left of the giro/ante info, next to "Esci": `Undo2` icon (lucide-react, size 16) + "Annulla", same style as "Esci", `disabled={history.length === 0}` with `disabled:opacity-40 disabled:cursor-not-allowed`. Toast: `fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-gray-900/90 text-white text-sm px-4 py-2 rounded-full shadow-lg`, cleared after 4000 ms by a `useEffect` timer on `toast`.

- [ ] **Step 5: Exit text and `App` wiring**

Exit modal warning becomes: "Uscendo chiudi la serata: il piatto e lo storico verranno cancellati." `App`: `handleStartGame(names, ante)` → `setGame({ version: 1, state: createGameState(names, ante), history: [] })` and switch to PLAY; `handleExit` → `clearGame()`, `setGame(null)`, switch to SETUP. Render `ActiveGame` only when `game` is set.

- [ ] **Step 6: Update `CLAUDE.md`**

Architecture: replace "Nothing is persisted…" with: the game is auto-saved to `localStorage` (`storage.ts`, key `7-e-mezzo:partita`, versioned `SavedGame`); every user move must call `recordMove()` before changing state so it can be undone; undo snapshots (`gameState.ts`) omit `logs` and rely on logs only ever being prepended.

- [ ] **Step 7: Verify suite, build and browser**

Run: `npm test && npm run build`. Expected: all pass.
Then `npx vite preview` and in the browser (3 players, ante 0.20): Raccogli → B wins €0.20 → Annulla: pot €0.60, all three `−€0.20`, toast "Annullato: Giocatore 2 vince la mano contro il banco −€0.20". Annulla again: back to "Nuovo Giro", pot €0.00, toast "Annullato: Tutti pagano la puntata iniziale (€0.20) +€0.60", "Annulla" disabled. Then reach a sbancato: Raccogli, Chiudi Banco (B becomes dealer), Raccogli, A and C each lose €0.10 (giro 2 starts, pot €0.80), C bets "Tutto" and wins; then Annulla: B is dealer again, pot €0.80, balances as before the hand.

- [ ] **Step 8: Commit**

```bash
git add components/ActiveGame.tsx App.tsx CLAUDE.md
git commit -m "Add undo and auto-save to the game screen"
```

### Task 4: Resume screen

**Files:**
- Create: `components/ResumeGame.tsx`
- Modify: `App.tsx`

**Interfaces:**
- Consumes: `loadGame`, `clearGame` (Task 2); `SavedGame`; Task 3's `game` state in `App`.
- Produces: `ResumeGame: React.FC<{ game: SavedGame; onResume: () => void; onNewGame: () => void }>`.

- [ ] **Step 1: `ResumeGame` component**

White card in the same style as `GameSetup`, title "Partita in corso", lines "<n> giocatori · Piatto €x.xx" and "Mazziere: <name>" (from `game.state.currentDealerId`). Buttons "Riprendi" (green, primary) and "Nuova partita" (secondary). "Nuova partita" switches the card to a confirm step in place: "Cancellare la partita salvata?" with "Annulla" (back) and "Sì, nuova partita" (red) → `onNewGame`.

- [ ] **Step 2: `App` resume flow**

`const [saved, setSaved] = useState<SavedGame | null>(() => loadGame())`. In SETUP view: if `saved` → render `ResumeGame` (`onResume`: `setGame(saved)`, PLAY; `onNewGame`: `clearGame()`, `setSaved(null)`), else `GameSetup`. `handleExit` also does `setSaved(null)`.

- [ ] **Step 3: Verify suite, build and browser**

Run: `npm test && npm run build`. Expected: all pass.
Browser: start a game, Raccogli, B wins €0.20, reload → "Partita in corso", "3 giocatori · Piatto €0.40", "Mazziere: Giocatore 1". Riprendi → pot €0.40, balances unchanged; Annulla works (pot €0.60). Reload, "Nuova partita" → confirm card → "Annulla" returns; "Sì, nuova partita" → setup screen; reload → setup screen (no card). Start a game, Esci → confirm → reload → setup screen.

- [ ] **Step 4: Commit**

```bash
git add components/ResumeGame.tsx App.tsx
git commit -m "Offer to resume a saved game on startup"
```
