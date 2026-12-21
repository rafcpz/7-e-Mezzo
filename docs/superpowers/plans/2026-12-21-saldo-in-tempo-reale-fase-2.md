# Saldo in tempo reale — Fase 2 (proposta di puntata e telefoni collegati) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lo sfidante propone la puntata dal proprio telefono; il telefono del banco la compila (mai applica) solo se è valida; il banco vede quanti telefoni sono collegati.

**Architecture:** Il canale (`SyncChannel`) si estende con proposte e presenza, con lo schema di `firebase/database.rules.json`. Una "scrivania" pura sul telefono del banco (`ProposalDesk`, dentro `HostSync`) giudica le proposte contro lo stato corrente dello store e lo sfidante selezionato; se accettata, `ActiveGame` compila il campo puntata. La pagina "guarda" riusa i tasti di puntata del banco (`BetPad`, estratto da `HandControls`).

**Tech Stack:** React 19, TypeScript, Vite, Zustand, Vitest (solo node), Playwright, Firebase Realtime Database + accesso anonimo, emulatore Firebase (`firebase-tools@16.0.1` via `npx`, `@firebase/rules-unit-testing` come devDependency).

**Spec:** `docs/superpowers/specs/2026-12-21-saldo-in-tempo-reale-design.md` (Fase 2).

## Global Constraints

- Testi in italiano; importi con `formatEuro` (`0,50 €`); "imposta" nell'interfaccia.
- **Il telefono del banco non applica mai una mano da solo.** Una proposta accettata compila solo il campo puntata.
- `gameStore.ts` e `gameState.ts` **non cambiano**. Il gioco non aspetta mai la rete; nessun errore di rete arriva al gioco.
- `firebase`, il canale locale e `hostSync` restano fuori dal pacchetto principale (`import()`).
- La pagina "guarda" non importa store, suoni (`coinSound`), `CoinPlate` né impostazioni.
- Schema Firebase **deciso** (è già in `firebase/database.rules.json`, l'utente lo sta pubblicando): `proposals/<stanza>/<uid>` = `{ playerId: string ≤64, amountCents: intero 1…10000000, seq: number, at: number ≤ now, result?: 'accepted'|'rejected' (solo il proprietario) }`; `viewers/<stanza>/<uid>` = timestamp. Le regole si cambiano **solo** per un difetto dimostrato da un test, e va segnalato nel report.
- La chiusura della stanza cancella `rooms`, `proposals`, `viewers` con **un solo** aggiornamento multi-percorso.
- La presenza si rimuove con `onDisconnect`.
- Nessuna credenziale e nessuna connessione al progetto Firebase vero: nei test solo il canale locale e l'emulatore (progetto `demo-7emezzo`).
- Pulsanti ≥ 44 px; caso principale 375 px in verticale; i tasti "vince" del banco restano a schermo con 5+ giocatori (nessuna riga in più nel layout del banco).
- `SavedGame` non cambia. La forma di `ViewSnapshot` non cambia.

## Review Focus

1. **Turno che cambia con la proposta in volo** (mano giocata a mano, annulla, cambio sfidante, banco ricaricato), anche quando lo sfidante è di nuovo lo stesso → rifiutata (Task 1, 4).
2. **Due telefoni con lo stesso nome, proposte doppie o ripetute** → vince la più recente, ognuna si applica una volta sola (Task 4, 7).
3. **La proposta arriva mentre il banco sta per toccare "vince"** → i tasti esito si bloccano per un attimo quando l'importo cambia sotto il dito (Task 5).
4. **Rete che cade** (banco o chi guarda) e **regole non ancora pubblicate** → la partita continua; chi propone lo sa; la stanza si cancella comunque (Task 3, 6).
5. **Stanza chiusa, mai pubblicata o ricreata** → niente errori a schermo, niente dati orfani (Task 2, 3).

---

## File Structure

| File | Responsabilità |
|---|---|
| `sync/proposal.ts` (nuovo) | Tipi, `parseProposal`, `seq`, `turnKey`, `isValidBet`. Puro. |
| `sync/proposalDesk.ts` (nuovo) | Sul banco: deduplica, ordine, turno, risposta. |
| `sync/channel.ts`, `localChannel.ts`, `firebaseChannel.ts`, `channel.contract.ts` | Proposte, presenza, chiusura completa. |
| `sync/hostSync.ts`, `useSharing.ts` | Aggancio della scrivania e conteggio. |
| `sync/viewersText.ts` (nuovo) | "N telefoni collegati". |
| `sync/proposalMessage.ts` (nuovo) | Cosa legge chi ha proposto. Puro. |
| `sync/useViewerLink.ts` (nuovo) | Presenza, invio e propria proposta sulla pagina "guarda". |
| `components/BetPad.tsx` (nuovo) | Tasti di puntata, usati da `HandControls` e `ProposalPanel`. |
| `components/ProposalPanel.tsx` (nuovo) | Riquadro "tocca a te" sulla pagina "guarda". |
| `firebase/rules.emulator.ts`, `firebase/channel.emulator.ts`, `firebase.json`, `vitest.rules.config.ts` | Prove con l'emulatore (`npm run test:rules`). |
| `e2e/helpers.ts`, `e2e/proposte.spec.ts` | Prove nel browser. |

---

### Task 1: La proposta (modulo puro)

**Files:**
- Create: `sync/proposal.ts`
- Test: `sync/proposal.test.ts`

**Interfaces:**
- Consumes: `GameState` (`types.ts`); `validateAmount`, `formatAmountInput` (`balances.ts`); `isAtLeastMinimum` (`tavolo/bet.ts`).
- Produces:

```ts
export type ProposalResult = 'accepted' | 'rejected';
export interface ProposalDraft { playerId: string; amountCents: number; seq: number }
export interface Proposal extends ProposalDraft { uid: string; at: number; result?: ProposalResult }
export const SEQ_SPAN = 1000;
export const MAX_AMOUNT_CENTS = 10_000_000;
export const MAX_PLAYER_ID = 64;
/** seq = istantanea vista × SEQ_SPAN, e sempre maggiore del precedente dello stesso telefono. */
export const nextSeq: (snapshotSeq: number, previousSeq: number) => number;
export const snapshotSeqOf: (seq: number) => number;
export function parseProposal(uid: string, raw: unknown): Proposal | null;
/** Cambia a ogni mossa, annulla o cambio di sfidante. */
export const turnKey: (state: GameState, challengerId: string) => string;
export function isValidBet(playerId: string, amountCents: number, state: GameState, challengerId: string): boolean;
```

`nextSeq` = `Math.max(snapshotSeq * SEQ_SPAN, previousSeq + 1)`. `turnKey` unisce `roundActive`, `currentDealerId`, `challengerId`, `logs[0]?.id`, `logs.length`, `pot`. `isValidBet` è vero solo se: mano attiva; `playerId === challengerId`; non è il mazziere; il giocatore esiste, non è `away`, non è in `playersPlayedThisRound`; `validateAmount(formatAmountInput(amountCents / 100)) === null`; `amountCents` intero positivo; `isAtLeastMinimum(amountCents / 100, ante, pot)`; `amountCents <= Math.round(pot * 100)`.

- [ ] **Step 1: Test che falliscono** in `sync/proposal.test.ts` (stati da `createGameStore` con `save` finto, come in `snapshot.test.ts`):
  - `nextSeq stays in the snapshot's range and grows`: `nextSeq(5, 0) === 5000`; `nextSeq(5, 5000) === 5001`; `nextSeq(6, 5001) === 6000`; `snapshotSeqOf(5001) === 5`.
  - `parseProposal accepts the schema`, con e senza `result`; l'`uid` è quello passato.
  - `parseProposal refuses anything else`: `null`, stringa, `playerId` vuoto o di 65 caratteri, `amountCents` 0 / negativo / 0.5 / 10000001 / stringa / `NaN`, `seq` mancante, `at` mancante, `result: 'ok'`.
  - `turnKey changes on every move, on undo and on a challenger change`.
  - `a valid bet from the challenger`: imposta 0,20, piatto 0,40: 20 e 40 sono valide.
  - `refuses`: altro giocatore; importo sotto il minimo (19); sopra il piatto (41); mano non attiva; sfidante `''`; mazziere; chi ha già giocato; chi è `away`.
  - `when the pot is below the ante the minimum is the whole pot` (piatto 0,10: 10 valida, 5 no).
- [ ] **Step 2:** `npx vitest run sync/proposal.test.ts` → FAIL (modulo mancante).
- [ ] **Step 3:** scrivere `sync/proposal.ts`.
- [ ] **Step 4:** `npx vitest run sync/proposal.test.ts` → PASS; `npx tsc` → pulito.
- [ ] **Step 5:** commit `Bet proposal: types and validation`.

---

### Task 2: Regole provate con l'emulatore

**Files:**
- Create: `firebase.json`, `vitest.rules.config.ts`, `firebase/rules.emulator.ts`
- Modify: `package.json` (script `test:rules`, devDependency `@firebase/rules-unit-testing@^6`), `.gitignore` (`*-debug.log`)
- Modify solo se un test dimostra un difetto: `firebase/database.rules.json`

**Interfaces:**
- Produces: `npm run test:rules` = `npx --yes firebase-tools@16.0.1 emulators:exec --project demo-7emezzo --only database,auth "vitest run --config vitest.rules.config.ts"`. `firebase.json`: regole `firebase/database.rules.json`, database su 9000, auth su 9099, UI spenta. `vitest.rules.config.ts`: `include: ['firebase/**/*.emulator.ts']`, `fileParallelism: false`, timeout 20 s. I file `*.emulator.ts` non sono raccolti da `npm test`.

- [ ] **Step 1: Test** in `firebase/rules.emulator.ts` con `initializeTestEnvironment({ projectId: 'demo-7emezzo', database: { rules: <contenuto del file> } })`, `assertSucceeds` / `assertFails`, stanza GUID v4 valida, `clearDatabase()` prima di ogni test. Stanze (fase 1): il proprietario crea e aggiorna; un altro utente e un anonimo no; `rooms` non si elenca; la stanza si legge senza accesso; istantanea di 20001 caratteri rifiutata; codice non GUID rifiutato. Proposte: ognuno scrive la sua solo se la stanza esiste; rifiutati: senza accesso, uid altrui, campo in più, campo mancante, `amountCents` 0 / -1 / 0.5 / 10000001, `playerId` di 65 caratteri, `at` futuro, `seq` non numero, `result` scritto da chi propone (da solo e dentro un `set`); il proprietario scrive `result` `accepted`/`rejected`, non `other`, non su una proposta che non c'è; il proprietario può farlo con una transazione sul nodo; `set` di una nuova proposta toglie `result`; legge il proprietario (elenco) e ognuno la propria; non legge un terzo, né senza accesso. Presenza: ognuno scrive la sua (con `serverTimestamp()`), non quella altrui, non nel futuro, non senza stanza; legge l'elenco solo il proprietario; ognuno toglie la sua anche a stanza chiusa. Chiusura: il proprietario cancella i tre rami con un solo `update` sulla radice (anche se la stanza non è mai stata scritta); un altro no; dopo aver cancellato la sola stanza l'ex proprietario non legge più le proposte; i rami orfani si possono solo cancellare, non leggere né riscrivere.
- [ ] **Step 2:** `npm run test:rules` → il comando parte e i test girano. Se un test fallisce, stabilire se sbaglia il test o la regola; un difetto della regola si corregge nel file e si scrive **in evidenza** nel report del task (l'utente deve ripubblicare).
- [ ] **Step 3:** `npm test` e `npx tsc` verdi.
- [ ] **Step 4:** commit `Rules tests with the Firebase emulator`.

---

### Task 3: Il canale: proposte, presenza, chiusura

**Files:**
- Modify: `sync/channel.ts`, `sync/localChannel.ts`, `sync/firebaseChannel.ts`, `sync/loadChannel.ts`, `sync/channel.contract.ts`, `sync/localChannel.test.ts`, `sync/hostSync.test.ts` (solo il finto canale)
- Create: `firebase/channel.emulator.ts`

**Interfaces:**
- Consumes: `Proposal`, `ProposalDraft`, `ProposalResult`, `parseProposal` (Task 1).
- Produces, aggiunti a `SyncChannel` (nessuno lancia in modo sincrono):

```ts
/** Banco: tutte le proposte valide della stanza, subito e a ogni cambiamento. */
watchProposals(roomId: string, onProposals: (list: Proposal[]) => void): () => void;
/** Banco: scrive `result` solo se la proposta di `uid` ha ancora quel `seq`. */
answerProposal(roomId: string, uid: string, seq: number, result: ProposalResult): Promise<void>;
/** Banco: quanti telefoni sono collegati; null se non si può sapere. */
watchViewers(roomId: string, onCount: (count: number | null) => void): () => void;
/** Chi guarda: scrive (sostituisce) la propria proposta. Rifiuta se la stanza non c'è. */
sendProposal(roomId: string, draft: ProposalDraft): Promise<void>;
/** Chi guarda: la propria proposta, con l'esito quando arriva. */
watchOwnProposal(roomId: string, onProposal: (p: Proposal | null) => void): () => void;
/** Chi guarda: si conta come collegato finché non si chiama la funzione restituita o cade la linea. */
announceViewer(roomId: string): () => void;
```

`closeRoom` cancella anche proposte e presenza.

- **Locale:** `LocalBackend.keys(prefix: string): string[]`; `createLocalChannel({ backend, deviceId, viewerId?, now? })` (`viewerId` = `deviceId` se manca). Chiavi `7-e-mezzo:canale-locale:proposte:<stanza>:<uid>` e `…:telefoni:<stanza>:<uid>`. Proprietario della stanza come oggi. `announceViewer` toglie la chiave su `pagehide` e `offline`, la rimette su `pageshow`, `online` e `visibilitychange` visibile. `watch` ora segnala anche `offline`/`live` secondo `navigator.onLine` (come `watchConnection`). `loadChannel` passa come `viewerId` un id per scheda salvato in `sessionStorage` (`7-e-mezzo:canale-locale:scheda`).
- **Firebase:** `createFirebaseChannel(config, options?: { appName?: string; emulator?: { databaseHost: string; databasePort: number; authUrl: string } })`. Tutti, anche chi guarda, usano l'accesso anonimo per proposte e presenza (`watch` della stanza resta senza accesso). `watchProposals`/`watchViewers` si riattaccano dopo 3 s se il database annulla l'ascolto (stanza non ancora scritta); `watchViewers` annullato segnala `null`. `answerProposal` usa `runTransaction` (nodo assente → `null`; `seq` diverso → annulla). `sendProposal` usa `set` con `at: serverTimestamp()`. `announceViewer`: a ogni `.info/connected` vero registra `onDisconnect().remove()` **poi** scrive `serverTimestamp()`; riscrive anche quando la pagina torna visibile; allo stop annulla l'`onDisconnect` e toglie il nodo; errori ignorati. `closeRoom`: un solo `update(ref(db), { 'rooms/<id>': null, 'proposals/<id>': null, 'viewers/<id>': null })`; se viene rifiutato (regole vecchie) cancella almeno `rooms/<id>`.

- [ ] **Step 1: Estendere il contratto** (`channel.contract.ts`): usare stanze `crypto.randomUUID()` e asserzioni asincrone (`await vi.waitFor(...)`) così lo stesso contratto gira contro l'emulatore; `make()` può essere asincrono. Nuove prove: `the host sees a viewer's proposal`; `an answer reaches the proposer`; `an answer to an older seq is ignored`; `a new proposal drops the old result`; `proposing in a room that does not exist rejects`; `another device cannot answer`; `the host counts announced viewers and forgets the stopped ones`; `closing the room removes proposals and presence` (dopo aver ricreato la stessa stanza, elenco vuoto e conteggio 0); `unsubscribing stops proposals and counts`.
- [ ] **Step 2:** `npx vitest run sync/localChannel.test.ts` → FAIL.
- [ ] **Step 3:** interfaccia e canale locale → PASS.
- [ ] **Step 4:** `firebase/channel.emulator.ts`: esegue `runChannelContract('firebase (emulator)', …)` con tre canali su tre `appName` diversi (nuovi per ogni prova) puntati all'emulatore, config finta `{ apiKey: 'demo', projectId: 'demo-7emezzo', databaseURL: 'http://127.0.0.1:9000?ns=demo-7emezzo-default-rtdb' }`, più: `closing works even if the room was already gone`. Poi scrivere il canale Firebase finché `npm run test:rules` è verde.
- [ ] **Step 5:** `npm test`, `npx tsc`, `npm run build` verdi; in `dist/` il chunk principale non contiene firebase.
- [ ] **Step 6:** commit `Channel: proposals, viewer presence, full room cleanup`.

---

### Task 4: La scrivania del banco

**Files:**
- Create: `sync/proposalDesk.ts`, `sync/viewersText.ts`
- Modify: `sync/hostSync.ts`, `sync/useSharing.ts`
- Test: `sync/proposalDesk.test.ts`, `sync/hostSync.test.ts`, `sync/viewersText.test.ts`

**Interfaces:**
- Consumes: Task 1 e 3.
- Produces:

```ts
// sync/proposalDesk.ts
export interface TableNow { state: GameState; challengerId: string }
export interface AcceptedBet { playerId: string; name: string; amountCents: number; turn: string } // turn = turnKey
export interface ProposalDeskOptions {
  current: () => TableNow;
  turnStart: (now: TableNow) => number; // primo seq di istantanea che mostra il turno attuale
  answer: (uid: string, seq: number, result: ProposalResult) => void;
  onAccepted: (bet: AcceptedBet) => void;
}
export class ProposalDesk { constructor(o: ProposalDeskOptions); receive(list: Proposal[]): void }
// HostSync: nuove opzioni
current?: () => TableNow; onAccepted?: (bet: AcceptedBet) => void; onViewers?: (count: number | null) => void;
// useSharing
export interface TableBridge { current: () => TableNow; onAccepted: (bet: AcceptedBet) => void }
useSharing(state, challengerId, table: TableBridge): Sharing // Sharing.viewers: number | null
// sync/viewersText.ts
export const viewersText: (count: number) => string;
```

Regole di `receive` (per le proposte senza `result` e non già viste, in ordine di `at`): si ricorda per ogni `uid` l'ultimo `seq` visto e si ignora ciò che non è maggiore; si rifiuta se `at` non è maggiore di quello dell'ultima applicata, se `snapshotSeqOf(seq) < turnStart(now)`, o se `!isValidBet(...)`; altrimenti si accetta: `onAccepted`, poi `answer('accepted')`. Se nello stesso turno era stata accettata la proposta di un altro `uid`, a quella si risponde `rejected` (superata). `receive` non lancia mai.

`HostSync`: tiene `turnKey` e il `seq` dell'istantanea da cui vale (aggiornati all'inizio di `update` e quando la scrivania chiede `turnStart`: se la chiave cambia, il turno parte dal prossimo `seq`). Ascolta proposte e presenza solo **dopo la prima pubblicazione riuscita**, una volta sola; `stop()` smette di ascoltare. Nessun errore del canale o dei callback esce. `useSharing` passa `table` tramite un ref; `viewers` è `null` se non si condivide o lo stato non è `live`. `viewersText`: 0 → `Nessun telefono collegato`, 1 → `1 telefono collegato`, n → `n telefoni collegati`.

- [ ] **Step 1: Test che falliscono.** `proposalDesk.test.ts` (store vero, `answer`/`onAccepted` finti): `accepts the challenger's bet and never touches the game` (lo stato dello store è lo stesso oggetto); `refuses a proposal built on a snapshot from before the turn`; `refuses the same player's old proposal after their hand was played` (2 giocatori); `refuses a proposal made before an undo`; `refuses when it is not their turn`; `applies each proposal once, even if delivered again`; `ignores proposals that already have a result`; `the newest of two phones wins and the older one is told it was replaced`; `a proposal older than the applied one is refused`; `a delivery in the wrong order is applied by time`. In `hostSync.test.ts`: ascolta solo dopo la prima pubblicazione riuscita; `stop` e `close` smettono di ascoltare prima di chiudere; una proposta con `seq` dell'istantanea pubblicata viene accettata, una con quella precedente al turno rifiutata, anche mentre la pubblicazione nuova è ancora in coda (throttle); il conteggio arriva a `onViewers`; un `watchProposals` che lancia non rompe la pubblicazione.
- [ ] **Step 2:** `npx vitest run sync/proposalDesk.test.ts sync/hostSync.test.ts sync/viewersText.test.ts` → FAIL.
- [ ] **Step 3:** scrivere il codice → PASS; `npm test`, `npx tsc` verdi.
- [ ] **Step 4:** commit `Dealer side: judge bet proposals and count viewers`.

---

### Task 5: Interfaccia del banco

**Files:**
- Modify: `components/ActiveGame.tsx`, `components/HandControls.tsx`, `components/SharePanel.tsx`

**Interfaces:**
- Consumes: `useSharing(state, challengerId, bridge)`, `AcceptedBet`, `turnKey`, `viewersText`.
- Produces: `HandControls` prop `proposal?: string | null` e `locked?: boolean`.

Comportamento:
- `bridge.current` legge `store.getState().state` e lo sfidante da un ref aggiornato a ogni render.
- `onAccepted`: scrive nel campo `formatAmountInput(amountCents / 100)`, toglie l'errore, ricorda `{ name, bet, turn }`, `haptic(20, settings.sound)`. Se l'importo nel campo **cambia**, i tasti "Vince il banco" / "Vince …" e "Chiudi banco" restano disabilitati per 700 ms.
- L'avviso "`<Nome>` propone 0,50 €" (`data-testid="proposal-notice"`, `role="status"`, color oro) prende il posto di "Puntata + pezzi" nella stessa riga (nessuna riga in più; il nome si tronca, l'importo no) finché `turnKey(state, challengerId) === turn`.
- Se il banco cambia sfidante e il campo contiene ancora l'importo proposto, il campo si svuota.
- `SharePanel`: prop `viewers: number | null`; sotto lo stato, `viewersText` (`data-testid="viewer-count"`) quando non è `null`. All'avviso di consenso si aggiunge: "Chi ha il link può anche proporre puntate: le confermi sempre tu." Nel menu la voce "Condividi partita" mostra sotto, in piccolo, `viewersText` quando è in diretta e ce n'è almeno uno.

- [ ] **Step 1:** implementare (la prova è nel Task 7: nessun jsdom nel progetto).
- [ ] **Step 2:** `npm test`, `npx tsc`, `npm run build`, `npm run test:e2e` verdi.
- [ ] **Step 3:** commit `Dealer screen: show the proposed bet and the connected phones`.

---

### Task 6: La pagina di chi guarda

**Files:**
- Create: `components/BetPad.tsx`, `components/ProposalPanel.tsx`, `sync/proposalMessage.ts`, `sync/useViewerLink.ts`
- Modify: `components/HandControls.tsx`, `components/WatchView.tsx`
- Test: `sync/proposalMessage.test.ts`

**Interfaces:**
- Consumes: canale (Task 3), `nextSeq`, `Proposal`, `ViewSnapshot`.
- Produces:

```ts
// components/BetPad.tsx: riga "Puntata" + totale, monete e banconote, tasti rapidi, "Altro", errore
export const BetPad: React.FC<{ bet: string; onBet: (v: string) => void; error: string | null;
  ante: number; pot: number; allInDisabled: boolean; sound: boolean; label?: React.ReactNode }>;
// sync/proposalMessage.ts
export interface SentProposal { seq: number; playerId: string; amountCents: number; turn: string; sentAt: number }
export const SILENT_AFTER_MS = 8000; export const REJECTED_SHOWN_MS = 10000;
export const viewerTurn: (s: ViewSnapshot) => string;
export function proposalMessage(a: { sent: SentProposal | null; own: Proposal | null; resultAt: number | null;
  failed: boolean; myTurn: boolean; turn: string; now: number }): { kind: 'waiting'|'silent'|'accepted'|'rejected'|'failed'; text: string } | null;
// sync/useViewerLink.ts
export function useViewerLink(roomId: string, roomExists: boolean): { own: Proposal | null; send(draft: ProposalDraft): Promise<boolean> };
```

`BetPad` è lo spostamento, senza cambiare nulla, della parte di puntata di `HandControls` (stessi nomi accessibili, stessi stati disabilitati, stesse classi); `HandControls` la usa.

`proposalMessage` (l'`own` conta solo se `own.seq === sent.seq`): `failed` → `Proposta non inviata: dillo a voce al banco.`; senza `result` e turno invariato → `Inviata <x>: aspetto il banco…`, dopo `SILENT_AFTER_MS` `Il banco non risponde: dillo a voce.`; senza `result` e turno cambiato → `null`; `accepted` e turno invariato → `Il banco ha la tua puntata di <x>.`, altrimenti `null`; `rejected` per `REJECTED_SHOWN_MS` da `resultAt`: `Proposta di <x> rifiutata: non è il tuo turno.` se `!myTurn`, altrimenti `Proposta di <x> rifiutata: riprova.`.

`ProposalPanel` (in `WatchView`, tra il riquadro del piatto e il tavolo): visibile quando `roundActive && challengerId === me.id && !me.played && !me.away && !me.isDealer`; titolo "Tocca a te", `BetPad` (`allInDisabled={!snapshot.allInAllowed}`, `sound` vero per la vibrazione), errore "La puntata non può superare il piatto!" come sul banco, pulsante `Proponi` / `Proponi 0,40 €` (≥ 48 px) attivo solo se importo ≥ minimo, ≤ piatto, nessun errore, fase `live`, e non c'è già lo stesso importo in attesa. La puntata composta si azzera quando cambia `viewerTurn`. Invio: `seq = nextSeq(snapshot.seq, max(seq dell'ultima inviata, own?.seq ?? 0))`. Il messaggio di esito (`data-testid="proposal-outcome"`, `role="status"`) si vede anche quando il riquadro non c'è più. Se tocca a me, il riquadro del piatto non ripete "Tocca a …".

`useViewerLink`: con `roomExists` carica il canale, chiama `announceViewer` e `watchOwnProposal`; smette quando diventa falso o si lascia la pagina; non si riavvia per i passaggi in diretta/non aggiornato. `send` restituisce `false` se la scrittura è rifiutata. Nella schermata "Chi sei?" una riga piccola: "Chi tiene il banco vede quanti telefoni sono collegati."

- [ ] **Step 1: Test che falliscono** in `sync/proposalMessage.test.ts`: uno per ogni ramo qui sopra, con i testi esatti, e `an answer to an older proposal is not shown`; `viewerTurn changes when a hand is played, on undo and on a challenger change`.
- [ ] **Step 2:** `npx vitest run sync/proposalMessage.test.ts` → FAIL; scrivere il modulo → PASS.
- [ ] **Step 3:** estrarre `BetPad`; `npm run test:e2e` verde (il banco si comporta come prima).
- [ ] **Step 4:** `useViewerLink`, `ProposalPanel`, `WatchView`.
- [ ] **Step 5:** `npm test`, `npx tsc`, `npm run build`, `npm run test:e2e` verdi. In `dist/`, il chunk `WatchView` non importa store né suoni.
- [ ] **Step 6:** commit `Watch page: propose your bet`.

---

### Task 7: Prove nel browser e documenti

**Files:**
- Create: `e2e/helpers.ts` (spostando gli aiuti di `condivisione.spec.ts`), `e2e/proposte.spec.ts`
- Modify: `e2e/condivisione.spec.ts`, `CLAUDE.md`, `docs/todo.md`, `firebase/SETUP.md`

- [ ] **Step 1: Prove** (due o più pagine nello stesso contesto, canale locale):
  - `a proposal fills the dealer's field and only the dealer plays the hand`: avviso "Giocatore 2 propone 0,40 €", piatto invariato finché il banco non preme; poi "Vince il banco" → piatto 1,20 € da entrambe; chi ha proposto ha letto "Il banco ha la tua puntata di 0,40 €".
  - `the propose button is there only on your turn` (e compare quando il banco seleziona Anna).
  - `an old proposal is refused` (scritta a mano in `localStorage` dalla pagina di chi guarda con un `seq` vecchio: campo del banco vuoto, `result` = `rejected`).
  - `the bet cannot be below the ante or above the pot`.
  - `two phones with the same name: the newest wins`.
  - `after an undo the player can propose again`.
  - `a proposal still works after the dealer reloads`.
  - `the dealer sees how many phones are connected` (0 → 1 → 2 → 1).
  - `stopping sharing removes proposals and presence` (nessuna chiave della stanza resta).
  - `without network the player cannot propose`.
- [ ] **Step 2:** `npm run test:e2e` verde.
- [ ] **Step 3:** `CLAUDE.md` (sezione `sync/`, comando `npm run test:rules`), `docs/todo.md` (cose da provare sui telefoni veri, pulizia di `proposals`/`viewers` abbandonati, limiti dell'accesso anonimo), `firebase/SETUP.md` (regole della fase 2, anche chi guarda fa l'accesso anonimo, nuovi casi da provare, pulizia).
- [ ] **Step 4:** `npm test`, `npx tsc`, `npm run test:e2e`, `npm run build`, `npm run test:rules` verdi.
- [ ] **Step 5:** commit `Phase 2: browser tests and docs`.
