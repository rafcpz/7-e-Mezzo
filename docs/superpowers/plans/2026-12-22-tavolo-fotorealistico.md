# Photorealistic Table Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The dealer's table is drawn in WebGPU (cloth, wood, plate, coins, notes) with two lights; where WebGPU is missing or breaks, today's drawing stays.

**Architecture:** `CoinPlate` keeps the physics, the loop and today's 2D canvas. It loads `tavolo/gpu/renderer.ts` with a deferred `import()`; when the first frame is ready a full-screen canvas behind the page fades in and today's drawing fades out. `Poses` (pure) turns the flat physics into 3D poses; the shaders are in `shaders.js`; the piece textures are painted in a worker.

**Tech Stack:** React 19, TypeScript strict, Vite 8, WebGPU/WGSL, Vitest, Playwright. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-22-tavolo-fotorealistico-design.md`. The approved prototype is the reference for the look and for every value the spec does not pin.

## Global Constraints

- No change to rules, saved games, sharing or sounds; the watch page loads nothing new; no graphics library.
- Menu copy: group «Luce del tavolo», items «Lampada alogena» and «Luce diffusa». The Kelvin values never appear in the interface.
- `Settings.light: 'alogena' | 'diffusa'`; missing or invalid → `'alogena'`, the other settings are kept.
- Light colours (linear): halogen `2.47, 1.81, 1.15`; diffuse `2.92, 2.41, 1.98`.
- Asset URLs go through `import.meta.env.BASE_URL` (the app is served under `/7-e-Mezzo/`).
- No ancestor of the plate may create a stacking context; the 2D canvas stays the first `<canvas>` in the document.
- Code comments in English, UI text in Italian.

## Review Focus

1. The device is lost while the phone is locked: today's drawing at once, one retry when the page is visible, the pot always right (Task 5, unit test on `graphicsPlan`; Task 6 e2e).
2. The page scrolls or the table changes size: the drawing follows the names (Task 6 e2e, plate position).
3. A phone capped at 30 fps (power saving): resolution is not lowered for nothing (Task 4, `Pace`).
4. More pieces than the buffers hold: the extra ones are not drawn, nothing breaks (Task 3).
5. Short landscape screen: the longer menu scrolls (Task 5).

---

### Task 1: Real weights, and the top piece leaves first

**Files:** Modify `tavolo/coinPhysics.ts`; Test `tavolo/coinPhysics.test.ts`

**Produces:** `COIN_GRAMS: Record<CoinDenom, number>` = 8.5, 7.5, 7.8, 5.74, 4.1, 3.92, 3.06, 2.3 (2 € → 1c). `sendOut` staggers by layer, highest first. `takeFromPile`, among equal denominations, takes resting pieces before moving ones, then the highest layer.

- [ ] Failing tests: a moving 1c hitting a still 2 € is thrown back more than a 2 € hitting a still 1c is slowed, and total momentum is kept by the hit; equal coins behave as before; `takeFromPile(500)` with two 5 € notes returns the one with the higher layer; after `sendOut(pile)` the highest layer has delay 0.
- [ ] Implement: in `collide`, when both are awake, `wa = 2·mb/(ma+mb)`, `wb = 2·ma/(ma+mb)` for both push and impulse; a sleeping coin keeps weight 0 as today.
- [ ] `npx vitest run tavolo` passes; commit.

### Task 2: The light setting

**Files:** Modify `settings.ts`; Test `settings.test.ts`

**Produces:** `Settings.light: TableLight`, `export type TableLight = 'alogena' | 'diffusa'`.

- [ ] Failing tests: settings saved without `light` load as `'alogena'` with the rest intact; `'x'` → `'alogena'`; `'diffusa'` round-trips.
- [ ] Implement, run `npx vitest run settings.test.ts`, commit.

### Task 3: Poses

**Files:** Create `tavolo/gpu/poses.ts`; Test `tavolo/gpu/poses.test.ts`

**Produces:** `NX = 25`, `NY = 13`, `CLOTH = -.05`, `MAX_PIECES = 95`, `MAX_NOTES = 48`, `INST = 40` (floats per instance), `plateTop(r)`, `class Poses { update(world: CoinWorld, dt: number, out: Float32Array, heights: Float32Array): { moved: boolean; coins: number; notes: number } }`. Instance 0 of `out` belongs to the table; pieces start at `INST`.

- [ ] Tests, with a real triangle–edge crossing check between a note's sheet and other notes and coins: notes thrown every 150 ms, 5,50 € thrown together, the bank closed, a partial win taking a note from under others. At most 0.5% of the pairs that involve a moving piece cross; no note vertex is more than .006 below the plate or a resting piece; every resting piece is within radius 1; 120 pieces do not throw and stay within the limits.
- [ ] Implement from the prototype's `Poses`, typed. Commit.

### Task 4: Drawing

**Files:** Create `tavolo/gpu/shaders.js`, `shaders.d.ts`, `meshes.ts`, `artWorker.ts`, `art.ts`, `pace.ts`, `renderer.ts`; Test `tavolo/gpu/pace.test.ts`, `tavolo/gpu/meshes.test.ts`

**Produces:**
- `createRenderer(canvas: HTMLCanvasElement, onFail: () => void, quality?: Quality): Promise<TableRenderer>`; rejects when WebGPU is unavailable.
- `TableRenderer { frame(world: CoinWorld, dt: number, view: View): boolean; ready(): Promise<void>; destroy(): void }`; `frame` returns true once the picture is final (48 still frames).
- `View { cx, cy, r, table: { x, y, a, b }, light: TableLight }` in CSS px, table centre relative to the plate's.
- `class Pace { scale: number; sample(ms: number): boolean }`: 90 frames averaging over 1000/45 ms lower the scale 2 → 1.5 → 1; if a step does not make frames at least 10% faster it is taken back and no other is tried.
- [ ] `Pace` and mesh tests (indices within range, unit normals), then the implementation. The previous view goes into the frame uniform, so scrolling has correct TAA velocities. Commit.

### Task 5: Into the app

**Files:** Create `tavolo/graphics.ts` (+ test); Modify `tavolo/CoinPlate.tsx`, `components/PlayTable.tsx`, `components/ActiveGame.tsx`, `index.css`

**Produces:** `graphicsMode(): 'auto' | '2d' | 'prova'` (dev server only, `localStorage['7-e-mezzo:grafica']`); `graphicsPlan(losses: number): 'retry' | 'stop'`; `CoinPlate` props `table`, `light`, `onGraphics?: (on: boolean) => void`; `.game-root[data-light="alogena"]` warms the colours.

- [ ] Implement; the menu group shows only while the new drawing is on; the menu scrolls on short screens. `npm run build` passes and the new code is in its own chunks. Commit.

### Task 6: Browser tests and docs

**Files:** Create `e2e/tavolo.spec.ts`; Modify `playwright.config.ts`, `CLAUDE.md`, `AGENTS.md`, `docs/todo.md`

- [ ] The existing tests run on the 2D drawing (`storageState` sets `7-e-mezzo:grafica` = `2d`). New WebGPU tests: starts with no console errors and stops at rest; the light changes the picture and is remembered; losing the device goes back to today's drawing; the menu has no light group on the 2D drawing.
- [ ] Every suite passes; real-phone checks go to `docs/todo.md`; commit and push.
