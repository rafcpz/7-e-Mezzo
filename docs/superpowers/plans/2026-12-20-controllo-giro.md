# Controllo del giro Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each player plays at most once per dealer giro; the app proposes the next player who hasn't played.

**Architecture:** Two pure functions in `gameState.ts` (giro advancement and next challenger), used by `ActiveGame.tsx` for the auto-selection, the guard, the disabled options and the ✓ marks.

**Tech Stack:** React 19, TypeScript, Vitest 2.

**Spec:** `docs/superpowers/specs/2026-12-20-controllo-giro-design.md`

## Global Constraints

- Rule: one play per player per dealer giro, no exceptions.
- UI text in Italian: option suffix "(✓ già giocato)".

## Review Focus

1. The hand that completes a giro must reset the ✓ marks and propose the first player after the dealer → test `completing the giro resets the list` + `next challenger after a completed giro`.
2. With 2 players (1 challenger) every hand completes the giro: the same challenger must stay selectable → test `two players: giro completes every hand`.
3. Players who played out of table order must be skipped by the auto-selection → test `skips players who already played`.
4. A stale selection (e.g. after undo) must not let a played player play again → guard in `handleTransaction`.
5. After undo the ✓ marks come back with the restored state → browser check in Task 2.

---

### Task 1: Pure giro functions

**Files:** Modify `gameState.ts`; Test `gameState.test.ts`

**Interfaces — Produces (in `gameState.ts`):**
- `advanceGiro(played: string[], playerId: string, challengerCount: number): { played: string[]; giroComplete: boolean }` — adds `playerId` once; when the list reaches `challengerCount`, returns `{ played: [], giroComplete: true }`
- `nextChallengerId(players: { id: string }[], dealerId: string | null, played: string[], afterId: string | null): string` — first player in table order after `afterId` (after the dealer when `afterId` is null or not found), wrapping around, that is not the dealer and not in `played`; `''` if none

- [ ] **Step 1: Failing tests**

```ts
const P = [{ id: 'A' }, { id: 'B' }, { id: 'C' }, { id: 'D' }];
it('marks a player as played', () => expect(advanceGiro([], 'B', 3)).toEqual({ played: ['B'], giroComplete: false }));
it('does not add a player twice', () => expect(advanceGiro(['B'], 'B', 3)).toEqual({ played: ['B'], giroComplete: false }));
it('completing the giro resets the list', () => expect(advanceGiro(['B', 'C'], 'D', 3)).toEqual({ played: [], giroComplete: true }));
it('two players: giro completes every hand', () => expect(advanceGiro([], 'B', 1)).toEqual({ played: [], giroComplete: true }));
it('first challenger is the one after the dealer', () => expect(nextChallengerId(P, 'B', [], null)).toBe('C'));
it('skips players who already played', () => expect(nextChallengerId(P, 'A', ['C'], 'B')).toBe('D'));
it('wraps around the table and skips the dealer', () => expect(nextChallengerId(P, 'A', ['B'], 'D')).toBe('C'));
it('next challenger after a completed giro', () => expect(nextChallengerId(P, 'A', [], 'D')).toBe('B'));
it('returns empty when everyone played', () => expect(nextChallengerId(P, 'A', ['B', 'C', 'D'], 'B')).toBe(''));
```

- [ ] **Step 2:** `npx vitest run gameState.test.ts` → FAIL (not exported)
- [ ] **Step 3:** implement both functions
- [ ] **Step 4:** `npm test` → all pass
- [ ] **Step 5:** commit `Add giro advancement and next-challenger functions`

### Task 2: Use them in the game screen

**Files:** Modify `components/ActiveGame.tsx`

**Interfaces — Consumes:** Task 1 functions.

- [ ] **Step 1:** `updateRoundProgress` uses `advanceGiro` (behaviour unchanged: +1 giro and the "Tutti i giocatori hanno giocato…" info log when `giroComplete`). Remove the closure-based `getNextChallengerId`.
- [ ] **Step 2:** `startRound` selects `nextChallengerId(players, dealerId, [], null)`. After a hand, compute `advanceGiro(gameState.playersPlayedThisRound, challenger.id, players.length - 1).played` and select `nextChallengerId(players, dealerId, thatList, challenger.id)`.
- [ ] **Step 3:** Guard in `handleTransaction`: return if the challenger is in `playersPlayedThisRound`.
- [ ] **Step 4:** Select options: players in `playersPlayedThisRound` are `disabled` with label `"<name> (✓ già giocato)"`. Giocatori panel: `Check` icon (lucide, size 14, `text-green-600`) after the name of players in that list.
- [ ] **Step 5:** `npm test && npm run build` → pass. Browser (4 players A,B,C,D; A dealer): Raccogli → B proposed; play B → C proposed, B disabled with ✓; select D manually, play → B and D disabled, C proposed; play C → giro 2, no ✓, B proposed. Annulla → ✓ on B and D back, C proposed/selectable. 2 players: every hand keeps Giocatore 2 selectable, giro increments each hand.
- [ ] **Step 6:** commit `Allow each player one play per giro`
