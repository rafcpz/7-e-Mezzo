# Il tavolo del banco — Implementation Plan

> Dopo la prova dell'app l'utente ha preferito la vista dall'alto (A). La proiezione del Task 1 è stata tolta
> (niente `plateGeom`, niente `tilt`: resta solo `place` su `CoinPlate`), il piatto è tondo e i posti non hanno
> scala. Valgono i Task 2-6, letti con la vista dall'alto.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La schermata del banco diventa un tavolo in prospettiva; la puntata proposta si cambia solo con «Modifica» e chi l'ha proposta viene avvisato.

**Architecture:** Due funzioni pure (`tavolo/plateGeom.ts`, `tavolo/tableLayout.ts`) decidono proiezione e posizioni; `components/PlayTable.tsx` le disegna e ospita `CoinPlate`. Lo stato "tastierino / puntata ferma / in modifica" resta in `ActiveGame`; l'avviso passa per l'istantanea pubblicata.

**Tech Stack:** React 19, TypeScript, Tailwind 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-tavolo-rilievo-design.md`

## Global Constraints

- Testi in italiano, importi con `formatEuro`.
- `gameStore.ts`, `gameState.ts`, `SavedGame`, `firebase/database.rules.json` non cambiano.
- Nessun antenato del piatto crea un contesto di sovrapposizione (`transform`, `opacity`, `filter`, `z-index`, `contain`).
- Il telefono del banco non gioca mai una mano da solo; il gioco non aspetta la rete.
- Pulsanti ≥ 44 px; «Chiudi banco» resta a schermo a 375×667, 375×812, 390×664, 390×745, 360×740, 844×390.

## Review Focus

1. Da 2 a 12 giocatori, anche su schermo basso: nessun posto sopra un altro o sopra il piatto.
2. Proposta che arriva mentre il banco sta modificando: non tocca il campo.
3. Turno che cambia a tastierino aperto (annulla, altro posto): si esce dalla modifica, nessun avviso vecchio.
4. Il telefono cambia o il piatto si sposta senza ridimensionarsi: le monete restano nel piatto.
5. Pagina di chi partecipa vecchia (senza `betChange`) o banco vecchio: nessun errore.

---

### Task 1: Proiezione del piatto e monete inclinate

**Files:** Create `tavolo/plateGeom.ts`, `tavolo/plateGeom.test.ts`; Modify `tavolo/coinArt.ts`, `tavolo/CoinPlate.tsx`.

**Produces:** `interface PlateGeom { cx; cy; R; tilt }`, `toScreen(g, x, y): {x, y}`, `toPlate(g, sx, sy): {x, y}`; `CoinPlate` props `tilt?: number` (default 1); `CoinPlateHandle.redraw()`.

- [ ] Test: con `tilt: 1` `toScreen` dà `cx + x·R, cy + y·R`; con `tilt: 0.5` la y si dimezza; `toPlate(toScreen(p)) = p`.
- [ ] Vederlo fallire, implementare, vederlo passare.
- [ ] `drawCoin`/`drawNote`: schiacciare di `tilt` moneta, ombre e spessore (bordo sotto la faccia quando `tilt < 1`).
- [ ] `CoinPlate`: piatto largo `size` e alto `size·tilt`, porcellana schiacciata in un figlio; `toUnits` con `toPlate`.
- [ ] Commit.

### Task 2: Disposizione del tavolo

**Files:** Create `tavolo/tableLayout.ts`, `tavolo/tableLayout.test.ts`.

**Produces:** `TABLE_TILT = 0.62`; `tableLayout(width, height, seats): { seatW, seatH, compact, depth, seats: {x, y, scale}[], top: Rect, plate: {cx, cy, d} }` (centri in px; `Rect = {left, top, width, height}`).

- [ ] Test, per n = 2…12 su 361×430, 361×250, 328×220, 440×320: un posto per giocatore, dentro il riquadro, nessuna coppia sovrapposta, il piatto non tocca nessun posto; posti in senso orario dall'alto a sinistra; in basso `scale` maggiore che in alto.
- [ ] Vederli fallire, implementare, vederli passare. Commit.

### Task 3: Il tavolo al posto di striscia e «Chi gioca», e il 🃏

**Files:** Create `components/PlayTable.tsx`; Modify `components/ActiveGame.tsx`, `components/HandControls.tsx`, `components/PlayerStrip.tsx`, `components/ResumeGame.tsx`, `index.css`, `e2e/helpers.ts`, `e2e/game.spec.ts`, `e2e/condivisione.spec.ts`, `e2e/proposte.spec.ts`.

**Produces:** `<PlayTable players dealerId challengerId balances played pickable onPick cardRef plateRef sound motion pot />`; i posti sono bottoni `data-testid="seat"` con nome accessibile = nome del giocatore, `aria-pressed` per chi gioca, dentro `role="group"` «Chi gioca» (a mano aperta) o «Giocatori».

- [ ] Aggiornare i test nel browser ai posti (il posto di chi ha già giocato resta, spento).
- [ ] Implementare; togliere `.picker` e le regole di `--plate-size` da `index.css`.
- [ ] `npx tsc --noEmit`, `npm test`, `npx playwright test e2e/game.spec.ts`. Commit.

### Task 4: «Modifica»

**Files:** Modify `sync/proposalFill.ts` (+test), `components/ActiveGame.tsx`, `components/HandControls.tsx`, `e2e/proposte.spec.ts`.

**Produces:** `proposalFill(field, bet, last, now, editing = false)`; stato `betMode: 'pad' | 'settled' | 'editing'`.

- [ ] Test: in modifica una proposta diversa dà `offer` anche a campo vuoto; una uguale dà `keep`.
- [ ] Test nel browser: proposta → niente tastierino; «Modifica» → vincite spente; «Lascia com'era» ripristina; «Fatto» gioca con l'importo nuovo; una proposta durante la modifica non cambia il campo.
- [ ] Implementare, far passare, commit.

### Task 5: L'avviso a chi aveva proposto

**Files:** Modify `sync/snapshot.ts`, `sync/hostSync.ts`, `sync/useSharing.ts`, `sync/proposalMessage.ts` (+test dei tre), `components/ProposalPanel.tsx`, `components/ActiveGame.tsx`, `e2e/proposte.spec.ts`.

**Produces:** `ViewBetChange { playerId; proposedCents; amountCents }`; `ViewSnapshot.betChange?`; `buildSnapshot(state, challengerId, seq, at, betChange?)`; `HostSync.update(state, challengerId, betChange?)`; `useSharing(state, challengerId, table?, betChange?)`; `proposalMessage({…, change})` con `kind: 'changed'` e testo `Il banco ha cambiato la tua puntata: 0,30 €.`

- [ ] Test: l'istantanea porta `betChange` solo se è dello sfidante e la mano è aperta; un campo malformato si ignora senza scartare l'istantanea; il messaggio `changed` vale finché l'ultima puntata inviata è quella cambiata.
- [ ] Test nel browser: il telefono di chi ha proposto legge l'avviso dopo «Fatto».
- [ ] Implementare, far passare, commit.

### Task 6: Verifica e documenti

- [ ] Schermate a 375×667 e 390×844 con 4, 6 e 12 giocatori, guardate una per una; monete ferme e in volo.
- [ ] `CLAUDE.md`: tavolo, posti, «Modifica», `betChange`.
- [ ] `npm test`, `npm run build`, tutti i test nel browser. Push.
