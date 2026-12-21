# Impostazioni della partita e cambio giocatori: piano di lavoro

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Configurable house rules (imposta, "Tutto" on the first giro, giri per dealer) and players joining, leaving and rejoining when the bank passes, without breaking the money invariant, undo, saved games or the end-of-night statistics.

**Architecture:** The rules and the seating live in `GameState` and are changed only by `gameStore.ts` actions; the UI reads pure helpers from `gameState.ts`. Players who leave stay in `players` with `away: true`, so balances and statistics keep counting them; everything that rotates or charges uses the seated players only. Seat changes are new `'seat'` log entries with no money movements; every entry that changes the dealer records the new `dealerId`, so `computeStats` follows the rotation without reconstructing it from table order. Old saves are normalized on load.

**Tech Stack:** React 19, TypeScript, Zustand 5 vanilla store, Tailwind 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-21-impostazioni-e-cambio-giocatori-design.md` (approved). Read `CLAUDE.md` first.

## Global Constraints

- All UI text in Italian; the interface calls the ante "imposta" (code keeps `ante`); amounts Italian-style (`formatEuro`, `formatBalance`).
- Invariant: the sum of the balances of **all** players (away ones included) plus the pot is 0, after every move and every undo.
- Balances are always derived from the logs (`computeBalances`), never stored; seat entries carry no `movements`.
- Rules live in the store and `gameState.ts` helpers; components hold no rules.
- Every user move records exactly one undo step, after its validation guards and before changing state; logs are only ever prepended.
- A game saved by today's version (no `rules`, no `away`, no `firstDealerId`, no `dealerId` on logs) opens with today's rules: "Tutto" forbidden on the first giro, no giro limit, everyone at the table; its statistics are unchanged.
- The giro limit only suggests: nothing is ever blocked by it.
- Seat changes are allowed only between banks: `!state.roundActive && state.logs.length > 0`. At least 2 players stay seated.
- Joiners and rejoiners sit last in the rotation (they get the bank last). A leaver who is the designated dealer passes the bank to the next seated player.
- The animated plate (`tavolo/`) is untouched; seat changes move no coins.
- Phone portrait (375 px wide) is the main layout; nothing may overflow horizontally (the e2e layout test must keep passing).
- Never commit `.claude/` or `opencode.json`. Commit by explicit paths. Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A player leaves with a non-zero balance, then the game goes on and someone rejoins: the invariant holds over all players and the leaver's balance is unchanged (Task 2 test).
2. The designated dealer leaves right after a sbancato: the bank goes to the next seated player, and the statistics credit that stint's first giro to the new dealer, not the leaver (Task 3 test).
3. A save written by today's version (and its undo history) loads with today's rules and undo still restores them (Task 1 test).
4. A joiner after a bank change pays the next imposta, is proposed as a challenger, and gets the bank last (Task 2 test).
5. Undo of a seat change restores seating, dealer and rotation exactly (Task 2 test).

---

### Task 1: Rules in the game state

**Files:**
- Modify: `types.ts`, `gameState.ts`, `storage.ts`, `App.tsx`
- Test: `gameState.test.ts`, `storage.test.ts` (create if missing)

**Interfaces:**
- Produces:
  - `types.ts`: `export interface GameRules { allowAllInFirstGiro: boolean; giriPerDealer: number | null }`; `GameState.rules: GameRules`; `GameState.firstDealerId: string | null`; `Player.away?: boolean`; `GameLog.type` gains `'seat'`; `GameLog.dealerId?: string` (the dealer after this entry).
  - `gameState.ts`: `export const DEFAULT_RULES: GameRules = { allowAllInFirstGiro: false, giriPerDealer: null }` (today's behaviour, used for old saves); `export const SETUP_DEFAULT_RULES: GameRules = { allowAllInFirstGiro: false, giriPerDealer: 3 }` (proposed in setup); `createGameState(names, ante, rules = DEFAULT_RULES, newId?)` (sets `rules`, `firstDealerId`); `isAllInAllowed(state: GameState): boolean` (`rules.allowAllInFirstGiro || gameRound > 1`); `giroLimitReached(state: GameState): boolean` (`giriPerDealer !== null && gameRound > giriPerDealer`).
  - `storage.ts`: `loadGame` normalizes old data: missing `rules` → `DEFAULT_RULES`, missing `firstDealerId` → `players[0].id`, in the state **and** in every history snapshot. Saves stay `version: 1`.
  - `App.tsx`: `handleStartGame(names, ante, rules)` passes `rules` to `createGameState`.

- [ ] **Step 1: Failing tests.** `gameState.test.ts`: `createGameState(['A','B'], 0.2)` has `rules` equal to `DEFAULT_RULES` and `firstDealerId` equal to the first player's id; with `{ allowAllInFirstGiro: true, giriPerDealer: 3 }` it stores them. `isAllInAllowed` is false at `gameRound 1` with default rules, true at `gameRound 2`, true at `gameRound 1` with `allowAllInFirstGiro: true`. `giroLimitReached` is false with `giriPerDealer: null` at any round, false at `gameRound 3` and true at `gameRound 4` with `giriPerDealer: 3`. `storage.test.ts` (in-memory storage object): a save shaped like today's (no `rules`, no `firstDealerId`, one history snapshot also without them) loads with `rules` equal to `DEFAULT_RULES` in the state and in the snapshot, and `firstDealerId` equal to `players[0].id`; a save with `rules: { allowAllInFirstGiro: 'x' }` is rejected (returns null).
- [ ] **Step 2:** `npx vitest run gameState.test.ts storage.test.ts` → FAIL.
- [ ] **Step 3:** Implement the interfaces above. `GameSetup` still calls `onStartGame(names, ante)`: give `App.handleStartGame` a third parameter defaulting to `SETUP_DEFAULT_RULES` until Task 4.
- [ ] **Step 4:** `npm test` and `npm run build` → green.
- [ ] **Step 5:** Commit `Keep the house rules in the game state`.

### Task 2: Seat changes in the store

**Files:**
- Modify: `gameState.ts`, `gameStore.ts`, `storage.ts` (accept `away` and `'seat'`)
- Test: `gameStore.test.ts`, `gameState.test.ts`

**Interfaces:**
- Consumes: Task 1 types and helpers.
- Produces:
  - `gameState.ts`: `seatedPlayers(players: Player[]): Player[]` (not `away`, table order); `canChangeSeats(state: GameState): boolean` (`!roundActive && logs.length > 0`).
  - `gameStore.ts` actions (each validates, then records one undo step, then writes one `'seat'` log with no `movements` and no `amount`):
    - `addPlayer(name: string): string | null` — returns an Italian error or null. Errors: not allowed now (`'Si cambia giocatori solo quando passa il banco.'`), empty name, name already used by any player (case-insensitive, trimmed, away players included: `'C\'è già un giocatore con questo nome.'`). New player: saldo 0, seated, placed last in the rotation. Log: `Entra ${name}`.
    - `removePlayer(id: string): string | null` — errors: not allowed now, unknown or already away, fewer than 3 seated (`'Al tavolo devono restare almeno 2 giocatori.'`). Marks `away: true`. If the leaver is `currentDealerId`, the bank passes to the next seated player (`isDealer` flags updated) and the log records `dealerId`. Log: `Esce ${name} con ${formatBalance(balance)}` where `balance` comes from `computeBalances` at that moment.
    - `rejoinPlayer(id: string): string | null` — errors: not allowed now, unknown or not away. Clears `away`, places them last in the rotation. Log: `Rientra ${name}`.
  - "Last in the rotation" means: in `players`, just before the current dealer in cyclic order (insert at the dealer's index; when the dealer is at index 0, append at the end). A rejoiner is moved there. Away players keep their place otherwise.
  - Everything that rotates or charges uses `seatedPlayers`: `collectAntes` (who pays, first challenger), `giroAfterHand` / `nextChallengerId` callers, `switchDealer` (next seated after the dealer), the challenger count of a giro. `playHand` refuses an away challenger.
  - `switchDealer` writes `dealerId: nextDealer.id` on the entry that rotates the bank (the `collect` entry, or the "vince la mano" entry of a sbancato).
  - `storage.ts` validation accepts `away` (boolean when present) and `'seat'` logs; old saves need no change.

- [ ] **Step 1: Failing tests** in `gameStore.test.ts` (3 players Anna, Bruno, Carla, imposta 0,20, using the existing `setup`, `bal`, `zeroSum` helpers):
  - `seat changes are refused during a round and before the first collect`: `addPlayer('Dario')` on a fresh game and after `collectAntes()` returns the "solo quando passa il banco" error and records no history.
  - `a joiner pays the next imposta, plays, and gets the bank last`: collect, `closeBank()` (dealer now Bruno, index 1), `addPlayer('Dario')` → null; `players.map(p => p.name)` equals `['Anna', 'Dario', 'Bruno', 'Carla']`, so the rotation from Bruno is Bruno → Carla → Anna → Dario (Dario gets the bank last). `collectAntes()` puts 0,80 in the pot and its movements cover the 4 seated ids; Dario is proposed as a challenger after Anna; `zeroSum` holds.
  - `a leaver keeps the balance and stops paying`: collect, Bruno loses 0,50 (`playHand(Bruno, 0.5, 'dealer')`), `closeBank()`, `removePlayer(Carla)` → null; the log message is `Esce Carla con −0,20 €`; next `collectAntes()` charges only the 2 seated; Carla's balance is unchanged; `zeroSum` holds; `removePlayer` of one more player returns the "almeno 2 giocatori" error.
  - `the designated dealer leaving passes the bank on`: collect, `closeBank()` (Bruno designated), `removePlayer(Bruno)` → `currentDealerId` is Carla, Carla `isDealer`, the seat log has `dealerId` Carla.
  - `a rejoiner keeps the balance and sits last`: a leaver rejoins at the next bank change; balance unchanged; placed just before the current dealer; `zeroSum` holds.
  - `undo of a seat change restores seating and dealer`: for each of add, remove (designated dealer), rejoin, `undo()` makes `state` deep-equal to the state before the move and returns `Annullato: <message>`.
  - `rotating entries record the new dealer`: after `closeBank()` the `collect` entry has `dealerId` of the new dealer; after a sbancato the "vince la mano" entry does, the SBANCATO banner does not.
  - `duplicate and empty names are refused`: `addPlayer(' anna ')` and `addPlayer('')` return errors.
- [ ] **Step 2:** `npx vitest run gameStore.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Keep `switchDealer`/`updateRoundProgress` the only places that rotate and advance giri.
- [ ] **Step 4:** `npm test` and `npm run build` → green (existing store tests unchanged and passing).
- [ ] **Step 5:** Commit `Let players join, leave and rejoin when the bank passes`.

### Task 3: Statistics follow the changing rotation

**Files:**
- Modify: `stats.ts`
- Test: `stats.test.ts`

**Interfaces:**
- Consumes: `GameState.firstDealerId`, `GameLog.dealerId`, `'seat'` entries, `Player.away`.
- Produces: `computeStats` unchanged in signature; `PlayerStats` gains `away: boolean`. Away players stay in `players` and in the rankings.
- Rules for the replay: the first dealer is `state.firstDealerId ?? players[0]?.id`. On a rotating entry (`collect`, or the sbancato payout) the new dealer is `log.dealerId` when present, else today's fallback (next in `players` order — only old saves reach it, and they have no seat changes). A `'seat'` entry with a `dealerId` different from the replay's current dealer moves the giro already credited to the current dealer (the designated one who left) to the new dealer. Other `'seat'` entries change nothing. `'seat'` is never counted as a giro.

- [ ] **Step 1: Failing tests** in `stats.test.ts`, built with `createGameStore` (not hand-written logs) so they follow the store: (a) a game with a joiner and a leaver gives each player the giri they actually held and the leaver keeps their sbancati and appears with `away: true`; (b) Review Focus 2: sbancato, then the designated dealer leaves: the leaver's giri do not include that stint and the new dealer's do, and `isCurrentDealer` is the new dealer; (c) a log array from today's format (no `dealerId`, no `firstDealerId`) gives the same numbers as before (reuse an existing fixture).
- [ ] **Step 2:** `npx vitest run stats.test.ts` → FAIL.
- [ ] **Step 3:** Implement the replay rules.
- [ ] **Step 4:** `npm test` → green.
- [ ] **Step 5:** Commit `Statistics follow players joining and leaving`.

### Task 4: "Impostazioni della partita" in the setup

**Files:**
- Modify: `settings.ts`, `components/GameSetup.tsx`, `App.tsx`
- Test: `settings.test.ts`, `e2e/game.spec.ts` (setup helpers keep working)

**Interfaces:**
- Consumes: `GameRules`, `SETUP_DEFAULT_RULES`, `validateAmount`, `parseAmount`, `formatAmountInput`.
- Produces:
  - `settings.ts`: `Settings.lastGame: { ante: number; rules: GameRules } | null` (default null; invalid or missing data → null, other settings unaffected).
  - `GameSetup` props: `onStartGame(players: string[], ante: number, rules: GameRules)`. On start, `App` (or `GameSetup`) saves `lastGame`.
- UI (in the current setup style, `.setup-card`): the "Imposta" block moves into a new section titled **Impostazioni della partita**, below the players, with:
  - **Imposta**: today's field, presets and validation; initial value from `lastGame.ante` or `0,20`.
  - **"Tutto" al primo giro**: a switch (`role="switch"`, `aria-checked` true when allowed), label `Puntare "Tutto" al primo giro`, state text `Vietato` / `Permesso`; default from `lastGame.rules` or `SETUP_DEFAULT_RULES` (vietato).
  - **Giri per mazziere**: chips `1`, `2`, `3`, `4`, `Senza limite` (single choice, `aria-pressed`); default `3` or `lastGame`.
  - One short line under the section: `Valgono per tutta la partita.`
- [ ] **Step 1: Failing test** in `settings.test.ts`: `lastGame` round-trips through `saveSettings`/`loadSettings`; a stored object without `lastGame` loads it as null; a malformed `lastGame` loads as null with `sound`/`motion` intact.
- [ ] **Step 2:** `npx vitest run settings.test.ts` → FAIL; implement; → PASS.
- [ ] **Step 3:** Build the section. Keep the e2e label `Imposta in euro` and presets working; add `getByRole('switch')` and the chip buttons to a new e2e step in Task 6.
- [ ] **Step 4:** `npm test`, `npm run build`, `npm run test:e2e` → green. Browser check at 375×667: section visible, no horizontal overflow, a second game proposes the last choices.
- [ ] **Step 5:** Commit `Game settings in the setup, remembered for the next game`.

### Task 5: Rules on the game screen

**Files:**
- Modify: `components/HandControls.tsx`, `components/ActiveGame.tsx`

**Interfaces:**
- Consumes: `isAllInAllowed`, `giroLimitReached` (Task 1).
- Produces:
  - `HandControls`: "Tutto" disabled when `!isAllInAllowed(game)` (title stays `Non disponibile al primo giro del mazziere`). When `giroLimitReached(game)`: above the outcome buttons a line `${giriPerDealer}° giro finito: passa il mazzo`, and "Chiudi banco e passa il mazzo" rendered as a full-width porcelain button instead of the underlined link. Playing on stays possible.
  - `ActiveGame` menu: a read-only block **Regole della partita** with `Imposta 0,20 €`, `"Tutto" al primo giro: vietato | permesso`, `Giri per mazziere: 3 | senza limite`.
- [ ] **Step 1:** Implement (logic is in the Task 1 helpers, already tested).
- [ ] **Step 2:** `npm test`, `npm run build`, `npm run test:e2e` → green. Browser check at 375×667: with `giriPerDealer: 1`, after every challenger has played once the hint and the primary button appear; with `allowAllInFirstGiro: true`, "Tutto" is enabled at giro 1; the menu shows the rules.
- [ ] **Step 3:** Commit `Apply the game rules on the game screen`.

### Task 6: "Chi entra, chi esce?" and the away players

**Files:**
- Create: `components/SeatChanges.tsx`
- Modify: `components/HandControls.tsx`, `components/ActiveGame.tsx`, `components/PlayerStrip.tsx`, `components/ExitSummary.tsx`, `components/HistoryPanel.tsx`, `components/ResumeGame.tsx`, `e2e/game.spec.ts`

**Interfaces:**
- Consumes: `canChangeSeats`, `seatedPlayers`, store `addPlayer` / `removePlayer` / `rejoinPlayer`, `computeBalances`.
- Produces:
  - `ActiveGame`'s challenger proposal (after undo, on resume) and `HandControls` use `seatedPlayers` for the challenger chips and for the collect button total (`Raccogli le puntate (…)` = seated count × imposta; the label text stays as today).
  - Next to "Raccogli le puntate", when `canChangeSeats(state)`: a secondary button **Chi entra, chi esce?** opening `SeatChanges` (a panel in the style of `HistoryPanel`): seated players with their balance and an **Esce** button (disabled when only 2 are seated), away players with their balance and a **Rientra** button, and a name field + **Aggiungi** (`aria-label="Nome di chi entra"`). Each action calls the store immediately (one undo step each) and shows the store's error message inline. A **Fatto** button closes the panel.
  - `PlayerStrip` shows seated players only. `ExitSummary` ranks all players and marks away ones with `uscito` next to the name (also in the copied text, e.g. `Anna +3,20 € (uscito)`). `HistoryPanel` gives `'seat'` an icon (`UserPlus` for Entra/Rientra, `UserMinus` for Esce, chosen from the message start or a helper) and no amount. `ResumeGame` counts seated players.
- [ ] **Step 1:** Build the UI.
- [ ] **Step 2:** e2e test `players join and leave when the bank passes`: start with 3 players, collect, close the bank, open "Chi entra, chi esce?", add `Dario`, make one player leave, close; collect: pot equals 3 × imposta; the strip shows 3 cards with Dario and without the leaver; undo once restores the leaver; Esci shows the leaver marked `uscito` after making them leave again. Also an e2e step for Task 4/5: set "Tutto" permesso and giri `1`, check "Tutto" is enabled at giro 1 and the hint appears after the giro.
- [ ] **Step 3:** `npm test`, `npm run build`, `npm run test:e2e` → green. Browser check at 375×667: panel fits, no overflow, the layout test passes.
- [ ] **Step 4:** Commit `Players join and leave between banks`.

### Task 7: Docs

**Files:** Modify `CLAUDE.md`, `docs/todo.md`.
- `CLAUDE.md` Architecture: `GameRules` and the helpers, seat actions and when they are allowed, `away` players (seated vs all), `'seat'` logs and `dealerId`, `firstDealerId`, old-save normalization, `lastGame` in settings, statistics replay rules.
- `docs/todo.md`: remove the two items now implemented ("Giocatori durante la partita", "Regole della casa configurabili"); keep "Prima di pubblicare" and add to its list: the "Chi entra, chi esce?" panel and the settings section on a real phone.
- [ ] **Step 1:** Edit; `npm test` and `npm run build` → green.
- [ ] **Step 2:** Commit `Document game settings and seat changes`.
