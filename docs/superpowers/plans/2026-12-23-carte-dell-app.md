# Giocare con le carte dell'app: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or superpowers:subagent-driven-development) if available; otherwise work through the tasks in order, test first. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** let people play Sette e Mezzo with cards dealt by the app, each on their own phone, when there is no real deck.

**Architecture:** the phone that opened the game deals. Pure card rules live in `carte/`; `gameStore` holds deck and hand next to (never inside) `GameState` and settles the money through the rules it already has. Public cards travel in the snapshot (`v: 2`), each covered card in a private Firebase branch, the phones' moves in another.

**Tech Stack:** React 19, TypeScript, Zustand vanilla, Tailwind 4, Firebase Realtime Database, Vitest, Playwright. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-23-carte-dell-app-design.md`. Look: `docs/superpowers/specs/2026-12-23-carte-bozze/` (open the HTML files through any static server with that folder at `/files/`; throwaway code, do not copy it as is).

## Global Constraints

- «Con il nostro mazzo» stays identical: screens, network, saves, snapshot `v: 1`. Existing tests stay green, unedited except where a type gains a field.
- A covered card or the deck never reaches the snapshot, a log, a phone it does not belong to, or the central screen (except while its owner holds the press).
- Points are integers in half points. Money goes only through the hand rules of `gameStore`, once per hand.
- UI text in Italian, code comments in English. No WebGL/WebGPU for cards: SVG and CSS transitions. Buttons never wait for an animation. With reduced motion (`isMotionReduced(settings.motion)`; on the players' page the system setting) cards appear without moving.
- Card drawings, `CardPlay`, `CardTable` and the desk load with a deferred `import()`. The pure rules may be in the main bundle.
- No ancestor of the coin plate may create a stacking context (see `CLAUDE.md`).
- Card drawings are original: do not trace a commercial deck. Card proportions 100×166.
- Deck of 40; matta = `denari-7`; reshuffle when the bank passes, before a hand with ≤ 2 cards left, and from the discards when the deck ends mid-hand.
- Do not deploy: never push or merge to `main`, never publish database rules.

## Review Focus

1. The central phone reloads right after the winning tap: the pot and balances must show the hand once. (Task 3)
2. A player opens the page on another phone mid-hand: the new phone gets the covered card, the old one no longer reads it. (Task 5)
3. A stale or doubled «Carta» arrives after the hand moved on: nothing is drawn. (Tasks 2, 5)
4. The deck ends mid-hand with the discards also empty or nearly so (12 players, long hands): still no duplicate card. (Task 2)
5. A long hand (8+ small cards) on a 375×667 phone: values readable, buttons on screen. (Task 7)

## File structure

- `carte/deck.ts`, `carte/score.ts`, `carte/hand.ts` (+ tests): pure rules.
- `carte/skin.ts`, `carte/PlayingCard.tsx`, `carte/art/*`: skins and drawings.
- `gameStore.ts`, `types.ts`, `storage.ts`, `stats.ts`, `settings.ts`: state, saving, preferences.
- `sync/tableView.ts`: the public view of a hand. `sync/cardMove.ts`: moves and private card, types and parsers. `sync/cardDesk.ts`: the dealer phone's side. `sync/useCardLink.ts`: a player's phone side.
- `components/CardTable.tsx` (central phone, below the table), `components/CardPlay.tsx` (a player's phone), `components/CardActions.tsx` (bet / «Carta» / «Sto», shared by both).

---

### Task 1: Deck and score

**Files:** Create `carte/deck.ts`, `carte/score.ts`; Test `carte/deck.test.ts`, `carte/score.test.ts`

**Interfaces (produces):**
```ts
export type Suit = 'denari' | 'coppe' | 'spade' | 'bastoni';
export type Card = `${Suit}-${1|2|3|4|5|6|7|8|9|10}`;        // 8 fante, 9 cavallo, 10 re
export const FULL_DECK: readonly Card[]; export const MATTA: Card; // 'denari-7'
export type RandomInt = (below: number) => number;           // uniform in [0, below)
export const cryptoInt: RandomInt;                           // crypto.getRandomValues, rejection sampling
export function shuffle(cards: readonly Card[], random: RandomInt): Card[];
export function isCard(x: unknown): x is Card;
export function cardName(card: Card): string;                // 'Sette di denari, matta', 'Fante di coppe', 'Asso di spade'
export const SEVEN_AND_A_HALF = 15;
export function points(cards: readonly Card[]): number;      // half points, best value of the matta
export function pointsText(half: number): string;
```

- [ ] **Step 1: Failing tests.** Deck: 40 distinct cards; `shuffle` keeps the same 40 and does not change its input; `cryptoInt(3)` over 3000 draws only gives 0, 1, 2, each more than 800 times. Score, in half points: `[denari-7]` 14; `+ re` 15; `+ 3` 14; `+ 7 di coppe` 15; `+ 4, + re` 15; `+ 5, + 3` 17 (bust: with half a point the total is 8 and a half); `4 + re + 2` 13; `5 + 3` 16; `fante` 1. `pointsText`: 1 → `mezzo`, 13 → `6 e mezzo`, 14 → `7`, 16 → `8`.
- [ ] **Step 2:** `npx vitest run carte` fails (modules missing).
- [ ] **Step 3: Implement.** Matta: with `s` the other cards, the largest value among 1, 2, 4, 6, 8, 10, 12, 14 half points that keeps the total ≤ 15, else 1.
- [ ] **Step 4:** `npx vitest run carte` passes. **Step 5:** commit.

### Task 2: The hand as a state machine

**Files:** Create `carte/hand.ts`; Test `carte/hand.test.ts`

**Interfaces (produces):**
```ts
export interface Hand {
  id: string; dealerId: string; challengerId: string;
  phase: 'bet' | 'challenger' | 'dealer' | 'done';
  betCents: number | null;
  challenger: Card[]; dealer: Card[];                 // [0] is the covered card
  outcome: 'player' | 'dealer' | null;                // the winner names of playHand
}
export interface CardsState {
  deck: Card[]; discards: Card[];
  step: number;                                       // grows by 1 with every applied change
  reshuffle: boolean;                                 // the bank has passed: a whole new shuffle at the next deal
  voided: boolean;                                    // the last hand was cancelled; until the next deal
  hand: Hand | null;                                  // a 'done' hand stays on show until the next deal
}
export type HandAction = { kind: 'bet'; cents: number } | { kind: 'card' } | { kind: 'stand' };
export function newCards(random: RandomInt): CardsState;
export function isHandOpen(c: CardsState): boolean;   // hand !== null && phase !== 'done'
export function deal(c: CardsState, who: { handId: string; dealerId: string; challengerId: string }, random: RandomInt): CardsState;
export function act(c: CardsState, playerId: string, action: HandAction, random: RandomInt): CardsState;
export function voidHand(c: CardsState): CardsState;
export function clearShown(c: CardsState): CardsState; // a 'done' hand goes to the discards
export function bankPassed(c: CardsState): CardsState; // reshuffle = true, step + 1, the hand on show stays
```
An invalid call returns the **same object**. `act` does not judge the amount (Task 3 does), only that it is a positive integer.

- [ ] **Step 1: Failing tests** (inject `random` and hand-made decks; the top of the deck is index 0; deal order challenger, then dealer):
  - deal gives one card each from the top, phase `bet`; a second `deal` while open is a no-op;
  - `bet` only by the challenger in `bet`; `card` / `stand` only by whose phase it is; each applied change adds 1 to `step`, a refused one none;
  - challenger over 15 → `done`, `outcome: 'dealer'`, the dealer still has one card; challenger at 15 → phase `dealer` by itself, also right after the bet with the matta case `denari-7` + figure on the first draw;
  - dealer over 15 → `player`; dealer at 15 → done by itself, `dealer`; `stand` compares, equal → `dealer`;
  - a dealer whose covered card is any value may stand at once;
  - `deal` reshuffles all 40 when `reshuffle`, or when ≤ 2 cards are left; with 3 left it does not;
  - drawing from an empty deck shuffles the discards only; at every point of 500 random hands with 12 challengers in turn, deck + discards + hand = the 40 cards, no duplicate (except between `bankPassed` and the next deal, when the shown hand is still counted once);
  - `voidHand` sends the cards to the discards, sets `voided`, moves nothing else; `deal` clears `voided`.
- [ ] **Step 2:** run, fails. **Step 3:** implement. **Step 4:** `npx vitest run carte` passes. **Step 5:** commit.

### Task 3: Store, money, saving

**Files:** Modify `types.ts`, `gameStore.ts`, `storage.ts`, `stats.ts`, `sync/snapshot.ts` (`LOG_TYPES`), `settings.ts`; Test `gameStore.test.ts`, `storage.test.ts`, `stats.test.ts`, `settings.test.ts`

**Interfaces:** consumes Tasks 1–2. Produces:
```ts
// types.ts
SavedGame.cards?: CardsState;            // absent = «Con il nostro mazzo»
GameLog['type'] gains 'skip';
// gameStore.ts (GameStoreState)
cards: CardsState | null;
dealCards(challengerId: string): boolean;
playCard(playerId: string, action: HandAction): boolean;   // false = refused, nothing changed
voidHand(): boolean;
skipPlayer(playerId: string): boolean;
// GameStoreOptions gains random?: RandomInt (default cryptoInt)
// settings.ts
Settings.cardSkin: string;               // default 'gioco'; unknown → 'gioco'
Settings.lastGame.deck: 'nostro' | 'app'; // missing → 'nostro'
```

- [ ] **Step 1: Failing tests.**
  - `dealCards` refuses without an active round, with a hand open, for the dealer, an `away` player or one who already played.
  - A bet is accepted only if `isValidBet(...)` from `sync/proposal.ts` accepts it (move that function to `tavolo/bet.ts` or keep the import, no cycle).
  - The last card of a hand settles the money in the **same** `set`: count the `save` calls: exactly one per `playCard`, and that save holds both `phase: 'done'` and the new log. Rebuilding a store from that save shows the same pot, and repeating the action is refused.
  - Win, loss, bust and sbancato give the same pot, logs, giro and `dealerId` as `playHand` with the same amount and winner.
  - While a hand is open `undo` returns null and `closeBank`, `playHand`, `skipPlayer` and seat changes do nothing. After an undo `cards.deck` is not restored, the shown hand is cleared, `step` has grown.
  - `closeBank` and a sbancato set `reshuffle`; the next `dealCards` starts from 40.
  - `skipPlayer`: marks the player as having played, no `movements`, pot unchanged, log `skip` «Anna salta il giro»; skipping the last one starts the next giro; `computeStats` giri are the same as if the hand had been played; `undo` restores it.
  - Storage: a save without `cards` loads without it; a malformed `cards` (duplicate card, missing card, unknown phase) loads the game with money intact and a fresh deck with no hand.
- [ ] **Step 2:** run, fail. **Step 3: Implement.** Extract the body of `playHand` into a function `(state, history, …) → { state, history, next } | error` used by both; `cards` never enters `HistoryEntry` or `GameState`.
- [ ] **Step 4:** `npm test` passes, `npx tsc` clean. **Step 5:** commit.

### Task 4: The drawn deck and the skin

**Files:** Create `carte/skin.ts`, `carte/PlayingCard.tsx`, `carte/art/pips.tsx`, `carte/art/figures.tsx`, `carte/art/back.tsx`; Test `carte/skin.test.ts`

**Interfaces (produces):**
```ts
export interface CardSkin {
  id: string; name: string;
  colors: { paper; edge; ink; red; yellow; blue; green; skin; white; brown: string };
  line: number;                                        // outline width, 0 = none
  corners: boolean;                                    // value in the corners, ½ on figures, star on the matta
  back: { drawing: 'lattice'; };
  replace?: (card: Card | 'back') => React.ReactNode | string | null; // a drawing or an image URL; null = the common one
}
export const SKINS: Record<string, CardSkin>;          // only 'gioco' now
export const skinOf: (id: string) => CardSkin;         // falls back to 'gioco'
// <PlayingCard card={Card | null} skin={CardSkin} label?={string} /> : null = covered, aria-label «Carta coperta»
```

- [ ] **Step 1: Failing tests** (`renderToStaticMarkup`): all 40 cards and the back render, each with `role="img"` and its `cardName`; the 40 markups are all different; the covered card's markup is the same whatever is behind it; `replace` returning an URL gives an `<image>`; `skinOf('boh')` is `gioco`.
- [ ] **Step 2:** fail. **Step 3: Draw.** Start from the «Da gioco» row of `skin-carte.html` (colours, layouts, corner marks 23/100 of the width). Then bring it closer to the Neapolitan tradition: richer coins, cups and knotty clubs, older robes and poses, distinct figures per suit (at least colours, headgear and what they hold). Ace of coins with the two-headed eagle, three of clubs with the moustached mask. No filters, no ids that collide when many cards are on the page.
- [ ] **Step 4:** tests pass; look at a screenshot of all 40 at 100 px and at 46 px wide and fix what cannot be told apart. **Step 5:** commit.

### Task 5: Channels, rules, desk

**Files:** Create `sync/cardMove.ts`, `sync/tableView.ts`, `sync/cardDesk.ts` (+ tests); Modify `sync/channel.ts`, `sync/firebaseChannel.ts`, `sync/localChannel.ts`, `sync/channel.contract.ts`, `sync/snapshot.ts`, `sync/hostSync.ts`, `firebase/database.rules.json`, `firebase/rules.emulator.ts`, `firebase/channel.emulator.ts`

**Interfaces (produces):**
```ts
// cardMove.ts
export type MoveKind = 'deal' | 'bet' | 'card' | 'stand';
export interface CardMove { playerId: string; step: number; kind: MoveKind; amountCents?: number }
export interface ReceivedMove extends CardMove { uid: string; at: number }
export interface PrivateCard { handId: string; playerId: string; card: Card }
export function parseMove(uid: string, raw: unknown): ReceivedMove | null;
export function parsePrivateCard(raw: unknown): PrivateCard | null;
// tableView.ts
export interface TableView {
  step: number; phase: 'deal' | 'bet' | 'challenger' | 'dealer' | 'done'; handId: string | null;
  challengerId: string | null; betCents: number | null;
  challenger: (Card | null)[]; dealer: (Card | null)[];     // null = covered
  challengerPoints: number | null; dealerPoints: number | null; // only when every card is face up
  left: number; outcome: 'player' | 'dealer' | null; voided: boolean;
  missing: string[];                                        // seated players with no phone
}
export function buildTable(cards: CardsState, challengerId: string, missing: string[]): TableView;
// channel.ts, added to SyncChannel (same promises: nothing throws, a stop may come at any moment)
watchHolders(roomId, cb: (uidByPlayer: Record<string, string>) => void): () => void;  // host: every claim, its own too
sendHand(roomId, uid, card: PrivateCard): Promise<void>;
clearHand(roomId, uid): Promise<void>;
watchOwnHand(roomId, cb: (card: PrivateCard | null) => void): () => void;
sendMove(roomId, move: CardMove): Promise<void>;
watchMoves(roomId, cb: (moves: ReceivedMove[]) => void): () => void;
announceHost(roomId): () => void;
watchHost(roomId, cb: (present: boolean | null) => void): () => void;   // null = cannot be read
```
Face up: the challenger's cover from `done`, or from phase `dealer` when their points are 15; the dealer's from phase `dealer` on and in `done`, a bust included. In phase `deal` with a finished hand, `phase` is `done` until the next deal.

Snapshot: `buildSnapshot` gains an optional `table`; with it `v` is 2, without it the JSON is byte for byte today's. `parseSnapshot` accepts 1 and 2; a `v: 2` without a valid `table` is `invalid`; 3 is `newer`.

Rules, in the style of the existing ones (owner check, room must exist, exact children, no priority): `hands/$room/$uid` read only by `$uid`, written only by the owner; `moves/$room/$uid` read by the owner and `$uid`, written by `$uid` only while `claims/$room/<playerId>` is `$uid`, `kind` one of four, `amountCents` as in `proposals` and only with `bet`; `hosts/$room` read by any signed-in user, a timestamp ≤ now written or removed by the owner. All three deletable like `proposals` once the room is gone.

- [ ] **Step 1: Failing tests.** Contract tests for each new method on both channels: a private card reaches its uid and nobody else; `clearHand`; a move reaches the host once and again after a change; a move for a player held by someone else rejects; host presence true, then false when its stop is called; `closeRoom` leaves nothing in the three branches. `closeRoom` against rules published before this change still closes the room. Rules tests: another uid cannot read a hand or write a move, the owner of another room neither. `tableView`: walk 200 random hands and assert that the JSON of every published view contains neither the deck nor a card that should be covered.
- [ ] **Step 2: Failing tests of `CardDesk`** (fake channel and store):
```ts
export class CardDesk {
  constructor(o: { channel; roomId; store: GameStore; challengerId: () => string; ownPlayerId: () => string | null;
    onChange(): void; onRefused(): void /* the database refuses the private card */ });
  play(playerId: string, kind: MoveKind, amountCents?: number): boolean; // the central phone's own player, no network
  missing(): string[]; dispose(): void;
}
```
  - applies a move only if `step` equals the current one and the player may do it; `deal` only from the dealer's phone or the central one, only when dealer and challenger both have a phone (`ownPlayerId` counts as one);
  - the same move received twice, or an old one after a reload, does nothing;
  - on deal and on restart writes each covered card to its holder's uid (never the central phone's own: it is already here); when a holder changes mid-hand clears the old uid and writes the new one; clears both when the hand is done or voided;
  - a refused `sendHand` is retried like the other writes and calls `onRefused` once.
- [ ] **Step 3:** implement; `HostSync` starts desk and `announceHost` only when `cards` is on, and then does not start the proposal desk.
- [ ] **Step 4:** `npm test` passes; `npm run test:rules` passes (needs Java; if the environment cannot run it, say so clearly in the final report). **Step 5:** commit.

### Task 6: Setup and the central phone

**Files:** Modify `components/GameSetup.tsx`, `App.tsx`, `components/ActiveGame.tsx`, `components/SharePanel.tsx`, `components/ResumeGame.tsx`, `sync/useSharing.ts`, `index.css`; Create `components/CardTable.tsx`, `components/CardActions.tsx`; Test `e2e/carte.spec.ts`

**Interfaces:** consumes Tasks 3–5. Produces `CardActions({ phase, betCents, onBet, onCard, onStand, disabled, … })`, using `BetPad` for the bet with a «Punta 0,40 €» button.

- [ ] **Step 1: Failing browser tests** (local channel, `newContext` / `watchAs` from `e2e/helpers.ts`; add `startWithCards(host, players)`. For known cards use a dev-only hook: `localStorage['7-e-mezzo:mazzo']`, a JSON list of cards used as the shuffled deck, read only under `import.meta.env.DEV`):
  - setup shows «Con il nostro mazzo» (selected the first time) and «Con le carte dell'app» with «Serve un telefono con internet per ogni giocatore»; without sharing available the second is not offered; the choice is proposed again next time;
  - starting with the app's cards opens the share panel, whose notice also says «Anche le carte passano da Google Firebase.»; before consent no cards can be dealt; closing it leaves a button that reopens it;
  - below the table: two panels (banco, sfidante) with cards, bet, «Anna sta decidendo», «Restano 36 carte nel mazzo»; no keypad and no «Vince…»;
  - «Dai le carte ad Anna» is disabled with «Aspettiamo Anna» until her phone is there; a tap on another seat changes the name; once dealt, seats, «Chiudi banco» and «Annulla» are off;
  - after the last giro «Chiudi banco e passa il mazzo» is the primary button and «Dai le carte» still works;
  - «Io sono…» Marco with Marco dealing: his covered card is shown only while the press lasts (mouse, touch, Space/Enter) and its value is in no attribute or text of the page otherwise;
  - «Annulla questa mano» asks for confirmation, no money moves, viewers read «Mano annullata»; «Salta Anna per questo giro» appears only when her phone is gone;
  - reload mid-hand → «Riprendi» → the same cards.
- [ ] **Step 2:** fail. **Step 3:** implement. `ActiveGame` renders `CardTable` instead of `HandControls` when `cards` is on; before the antes the «Raccogli le puntate» button and «Chi entra, chi esce?» stay as today. After «Smetti di condividere» the hand waits and the panel offers to share again.
- [ ] **Step 4:** `npx playwright test e2e/carte.spec.ts` passes, then `npm run test:e2e`. **Step 5:** commit.

### Task 7: A player's phone

**Files:** Create `components/CardPlay.tsx`, `sync/useCardLink.ts`; Modify `components/WatchView.tsx`, `sync/useViewerLink.ts`; Test `e2e/carte.spec.ts`

**Interfaces:** `useCardLink(roomId, on, playerId)` → `{ card: PrivateCard | null; host: boolean | null; pending: boolean; noAnswer: boolean; play(kind, amountCents?): void }`. `pending` ends when the snapshot's `step` changes; `noAnswer` after 8 s, then the same move can be sent again (same `step`).

- [ ] **Step 1: Failing browser tests:**
  - a whole hand from two phones: Anna sees her card with «La vedi solo tu», bets, «Carta», «Sto»; the dealer's phone turns its card and plays; both read the outcome («Vinci tu: +0,40 €», «Vince il banco: −0,40 €») and the new balance; one hand each for win, loss, bust (then both covers are shown), automatic 7 e mezzo, tie, sbancato;
  - a third phone sees backs only: assert on the page's HTML **and** on the room JSON in `localStorage`;
  - the dealer's phone has «Dai le carte ad Anna»; double tap on «Carta» draws one card;
  - the viewer's phone reloaded mid-hand finds its card; the same name taken on another phone mid-hand gets it there;
  - the central phone's page closed: «Il telefono al centro non è collegato», buttons off; back again: play goes on;
  - at 375×667 with 9 cards in hand the buttons are inside the viewport and every card's corner is visible;
  - with «Con il nostro mazzo» the page is as before and does not request the card chunks.
- [ ] **Step 2:** fail. **Step 3:** implement after `schermate.html`: name and balance, pot and bet; the dealer's cards; «Le tue carte» with the points; the actions. Table balances and last hands below. The chime also rings at the start of the dealer's phase. `ProposalPanel` is not rendered for a `v: 2` snapshot.
- [ ] **Step 4:** both suites pass. **Step 5:** commit.

### Task 8: Movement, polish, documents

**Files:** Modify `components/CardTable.tsx`, `components/CardPlay.tsx`, `index.css`, `CLAUDE.md`, `AGENTS.md`, `firebase/SETUP.md`, `docs/todo.md`

- [ ] **Step 1:** CSS transitions: cards slide in from the deck one at a time, a covered card turns over, the old hand leaves towards the discards, a short shuffle when `left` goes back up. Test: with reduced motion no card has a running animation, and in both modes «Carta» can be tapped while cards move.
- [ ] **Step 2:** Screenshots at 375×667, 390×844, 844×390 and 1280×800 of every phase on both screens; fix overlaps, contrast below 4.5:1 and targets under 44 px.
- [ ] **Step 3:** Documents: `CLAUDE.md` / `AGENTS.md` (architecture of `carte/`, the new branches, the dev deck hook, storage), `firebase/SETUP.md` (rules to republish **before** the merge), `docs/todo.md` (real-phone checks for the cards, free-plan writes, the anonymous-access limit on covered cards).
- [ ] **Step 4:** `npm test`, `npm run build`, `npm run test:e2e`, `npm run test:rules` all pass. Check in `dist/assets` that the main chunk grew by less than 8 kB gzip and holds no card drawing. **Step 5:** commit.
