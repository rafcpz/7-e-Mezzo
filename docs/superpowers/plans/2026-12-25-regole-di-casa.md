# Regole di casa Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The table's own rules: «matta» is who deals, the re di denari is the wild card («redda»), earlier reshuffles, burnable fours, «Banco senza pagare».

**Architecture:** Card rules stay in the pure machine of `carte/`; money only in `gameStore.ts`; both new rules are optional flags of `GameRules`. Phones get one new move, `burn`.

**Tech Stack:** React 19, TypeScript, Zustand, Vitest, Playwright, Firebase rules.

**Spec:** `docs/superpowers/specs/2026-12-25-regole-di-casa-design.md`

## Global Constraints

- UI in Italian, code and comments in English. Person who deals = «matta»; «banco» stays in the words of the game.
- `GameRules.burnFours?` and `GameRules.freeBank?`: absent = no. The save stays version 1.
- The snapshot carries burned fours and the rule, never «can burn now».
- Sum of balances + pot = 0 after every move. «Annulla» takes back each money move in one step.
- The table keeps its size in every phase (check 360×640 and landscape).

## Review Focus

- A hand cancelled with the redda covered: the next deal still reshuffles (Task 1).
- The phone that burned must not show or bet on the old 4 while the new card travels (Task 3).
- A save from before, with a hand open and no `burned`: loads, all 40 cards accounted for (Task 1).
- «Banco senza pagare» won by someone who already played the giro: the giro does not become whole (Task 4).
- The central phone must not tell the others that the challenger holds a 4 (Task 3).

---

### Task 1: The cards — `carte/deck.ts`, `score.ts`, `hand.ts`, `PlayingCard.tsx`, tests beside them

**Produces:** `REDDA: Card = 'denari-10'` (replaces `MATTA`); `mixDeck(random: RandomInt): Card[]`; `withRedda`; `Hand.burned: { dealer: Card[]; challenger: Card[] }`; `HandAction` gains `{ kind: 'burn' }`; `canBurn(cards: readonly (Card | null)[]): boolean` (one card, a 4).

- [ ] Failing tests: redda scores as the matta did, `denari-7` is 14 and with `coppe-3` 20; `cardName('denari-10')` = «Re di denari, redda»; `mixDeck` never ends with the redda, 40 different cards, chi-square of card × position within bounds over 40 000 shuffles; fresh deck at the deal with 4 cards and not with 5, with the redda in the discards, in the hand on show, or after `voidHand`; burn in `bet` by the challenger and in `dealer` by the dealer, twice in a row, never with another card, two cards, or in `challenger`; burned cards go to the discards; `parseCards` with and without `burned`.
- [ ] `mixDeck`: draw the last card among the 39 that are not the redda, `shuffle` the other 39 before it. `deal` reshuffles when `reshuffle`, `deck.length <= 4` or `!deck.includes(REDDA)`.
- [ ] Star and corner mark on the redda. `npm test`, commit.

### Task 2: Store, rules and the app's players — `types.ts`, `gameStore.ts`, `settings.ts`, `storage.ts`, `carte/botPlay.ts`

**Produces:** `playCard(id, { kind: 'burn' })`, refused without `rules.burnFours`; `BotView.burnFours: boolean`.

- [ ] Failing tests: store refuses or burns by the rule, no money and no history entry; settings and saves keep both flags and drop wrong types; bots never burn with the rule off; the dealer burns a 4 against an open 7 and stands against an open 3; each character both burns and keeps, prudente more than spericolato; burned cards are not among the unseen.
- [ ] Percentages set from a throwaway simulation. The dealer compares the best chance from the 4 with the mean over the unseen cards. Commit.

### Task 3: Network and card screens — `sync/cardMove.ts`, `tableView.ts`, `snapshot.ts`, `firebase/*`, `carte/words.ts`, `CardBet`, `CardActions`, `CardTable`, `CardPlay`

**Produces:** `MoveKind` gains `'burn'`; `TableView.burned` (missing or malformed → empty); `ViewSnapshot.burnFours?: true` only with `table`; `burnedText(...)`, `REDDA_OUT`.

- [ ] Failing tests: `burn` parses without `amountCents` only; a phone's burn sends it a new card; the snapshot of a covered 4 differs from that of a covered 5 in nothing; rules emulator accepts `burn`, refuses it with an amount.
- [ ] Own phone and solo: «Brucia il 4» only with a 4. Central phone: «Hai un 4? Brucialo» for the challenger always, «Non è un 4» when it is not. Dealer: third key beside «Carta» and «Sto». `CardPlay` ignores a private card that is among the burned.
- [ ] «Anna ha bruciato un 4», «È uscita la redda: si rimescola» on both screens. `SETUP.md`. e2e: central phone, connected phone, solo. Commit.

### Task 4: «Banco senza pagare» — `gameStore.ts`, `stats.ts`, `components/FreeBank.tsx`, `HandControls`, `ActiveGame`

**Produces:** `freeBank(challengerId: string, winner: 'player' | 'dealer'): boolean`; `GameLog.free?: true`.

- [ ] Failing tests: win empties the pot, passes the bank, counts as sbancato, not as a hand of the giro; loss moves nothing, keeps turn and giro, leaves a `win` log with no movements; allowed to who has played and in the first giro; refused to the dealer, to who is away, between rounds, with the rule off, with the app's cards; one undo each.
- [ ] `FreeBank` is a `Sheet`: who called, then the two outcomes. After a loss the toast «Rimescolate e mostrate l'ultima carta». e2e won, lost, undone. Commit.

### Task 5: Setup, words, documents

- [ ] `RulesForm` gets `cards: boolean`: «I 4 si possono bruciare» with the app's cards, «Banco senza pagare» with a real deck. `GameMenu` lists the one that is on.
- [ ] «mazziere» → «matta» everywhere on screen, with the tests that read it. e2e: switches shown where they belong and remembered.
- [ ] `CLAUDE.md`. Whole `npm test`, `npm run build`, `npm run test:rules`, `npm run test:e2e`; screenshots at 360×640 and landscape. Commit, push.
