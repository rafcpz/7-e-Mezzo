# Saldo in tempo reale — Fase 1 (sola lettura) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Il telefono che tiene la partita può condividerla con un link/QR; gli altri telefoni la guardano in diretta (proprio saldo in evidenza, piatto, banco, giro, tavolo, ultime mani), in sola lettura.

**Architecture:** Un livello `sync/` fuori dalle regole: una funzione pura costruisce una **istantanea** (`ViewSnapshot`) dallo stato di gioco; `HostSync` la pubblica (con raggruppamento) su un `SyncChannel` (interfaccia sottile). Implementazioni del canale: Firebase Realtime Database (produzione, caricato solo su richiesta) e un canale locale (test e sviluppo). La pagina "guarda" (`#/guarda/<GUID>`) si abbona alla stanza e mostra l'istantanea; non importa store, suoni né piatto.

**Tech Stack:** React 19, TypeScript, Vite, Vitest (solo node, niente jsdom), Playwright; nuove dipendenze `firebase` (modulare, solo in chunk differito) e `qrcode-generator`.

**Spec:** `docs/superpowers/specs/2026-12-21-saldo-in-tempo-reale-design.md` (Fase 1; la Fase 2 ha un suo piano e **non** è qui).

## Global Constraints

- Testi dell'interfaccia in italiano; importi con `formatEuro` / `formatBalance` (formato `1,30 €`, meno U+2212); "imposta" nell'interfaccia (nel codice `ante`).
- App statica sotto `/7-e-Mezzo/` (`base` in `vite.config.ts`): il link alla pagina "guarda" usa il `#` (`…/7-e-Mezzo/#/guarda/<GUID>`); nessun percorso hard-coded a `/`.
- Nessun segreto nel pacchetto. La configurazione web di Firebase è pubblica per progettazione; la sicurezza sono le regole del database (`firebase/database.rules.json`).
- Codice stanza = **GUID** (UUID v4, `crypto.randomUUID()`), mai derivato da nomi né da orari.
- Condivisione **spenta di default**, con avviso prima di accenderla: "I nomi e i saldi di questa partita verranno inviati a Google Firebase finché condividi. Chiunque abbia il link può vederli."
- Dati minimi: solo l'istantanea (nomi, saldi, piatto, banco, giro, sfidante, ultime 10 voci dello storico). Mai `history`, `rules` completo, `firstDealerId`, `playersPlayedThisRound` o altro stato interno.
- Chi guarda **non può** cambiare lo stato; il gioco **non aspetta mai** la rete: un errore di sincronizzazione non blocca, non rallenta e non perde mosse.
- Il pacchetto principale non deve crescere: `firebase` e il canale locale si caricano con `import()` solo quando si condivide o si guarda; `qrcode-generator` solo all'apertura del pannello.
- Il lavoro `impostazioni e cambio giocatori` è già nel codice (`Player.away`, `GameState.rules`, log `seat`): l'istantanea si costruisce con una funzione pura, non copia lo stato.
- Il salvataggio (`storage.ts`, `SavedGame`) **non cambia**: codice stanza e identità "Chi sei?" stanno in chiavi `localStorage` separate.
- Pulsanti e aree toccabili ≥ 44 px; telefono in verticale (375 px) come caso principale.

## Review Focus

Input o condizioni che la specifica implica ma che i test "normali" non esercitano; ognuna ha il suo test nel task indicato.

1. **Link con codice non valido, stanza mai esistita o già chiusa** → la pagina mostra "La partita non esiste o è finita", mai un errore a schermo vuoto (Task 2, 6).
2. **Istantanea di un formato più nuovo, o dati corrotti/di tipo sbagliato** → "Aggiorna la pagina" / ultimo stato buono mantenuto; nessuna eccezione nel render (Task 1, 6).
3. **Il giocatore scelto in "Chi sei?" non c'è più** (id sconosciuto, o è uscito/`away`, o entra uno nuovo a partita in corso) → si richiede di nuovo "Chi sei?" invece di mostrare un saldo vuoto; chi è `away` si può ancora scegliere e vede il suo saldo (Task 1, 6).
4. **La rete cade o il servizio rifiuta la scrittura mentre si gioca** → la partita continua identica, la pubblicazione riprova alla mossa successiva, chi guarda vede "Non aggiornato da N s" (Task 3, 4, 6).
5. **Il banco ricarica la pagina, riprende la partita, esce, o ne inizia una nuova** → ritrova la stessa stanza; con "Esci"/"Nuova partita"/"Smetti di condividere" la stanza è cancellata e il codice dimenticato; una stanza rimasta senza partita salvata si cancella all'avvio (Task 2, 5, 7).

---

## File Structure

| File | Responsabilità |
|---|---|
| `sync/snapshot.ts` (nuovo) | Tipo `ViewSnapshot`, `buildSnapshot`, `serializeSnapshot`, `parseSnapshot`, `isExpired`. Puro. |
| `sync/room.ts` (nuovo) | GUID stanza, `watchUrl`, `parseWatchHash`, chiavi `localStorage` (stanza ospitata, identità), `endHosting`. |
| `sync/channel.ts` (nuovo) | Interfaccia `SyncChannel` e tipi di stato. |
| `sync/localChannel.ts` (nuovo) | Canale locale (memoria / `localStorage` + evento `storage`): test e sviluppo. |
| `sync/channel.contract.ts` (nuovo) | Prove di contratto riusabili da ogni canale. |
| `sync/hostSync.ts` (nuovo) | `HostSync`: costruisce e pubblica le istantanee, raggruppa, gestisce errori e chiusura. |
| `sync/watchState.ts` (nuovo) | Stato puro di chi guarda (fasi, scadenza, "non aggiornato da"). |
| `sync/syncConfig.ts` (nuovo) | `FIREBASE_CONFIG` (da compilare), `chooseBackend`, `syncAvailable`. |
| `sync/loadChannel.ts` (nuovo) | `loadChannel()`: `import()` differito del canale scelto. |
| `sync/firebaseChannel.ts` (nuovo) | Canale Firebase Realtime Database + accesso anonimo. |
| `sync/useSharing.ts`, `sync/useWatch.ts` (nuovi) | Hook React sottili sopra `HostSync` e `watchState`. |
| `firebase/database.rules.json`, `firebase/SETUP.md` (nuovi) | Regole di accesso e passi manuali per creare il progetto. |
| `components/QrCode.tsx`, `components/SharePanel.tsx`, `components/WatchView.tsx` (nuovi) | Interfaccia. |
| `components/ActiveGame.tsx`, `App.tsx` (modificati) | Voce di menu "Condividi partita", percorso `#/guarda/…`, pulizia stanza. |
| `e2e/condivisione.spec.ts`, `CLAUDE.md` (nuovo/modificato) | Prova nel browser con due pagine; documentazione. |

Il lavoro in corso di un'altra sessione tocca `components/ActiveGame.tsx` e `components/HandControls.tsx` (modifiche non ancora committate al momento della stesura): applicare le modifiche **sopra lo stato attuale** di quei file, senza ripristinarli.

---

### Task 1: L'istantanea

**Files:**
- Create: `sync/snapshot.ts`
- Test: `sync/snapshot.test.ts`

**Interfaces:**
- Consumes: `GameState`, `GameLog` (`types.ts`); `computeBalances`, `isApproximatelyZero` (`balances.ts`); `isAllInAllowed` (`gameState.ts`); `minimumBet` (`tavolo/bet.ts`).
- Produces (usati dai task 3–7):
  - `SNAPSHOT_VERSION = 1`, `RECENT_LOGS = 10`, `SNAPSHOT_MAX_AGE_MS = 12 * 60 * 60 * 1000`, `SNAPSHOT_MAX_CHARS = 20000`
  - `interface ViewPlayer { id: string; name: string; balance: number; isDealer: boolean; away: boolean; played: boolean }`
  - `interface ViewLog { id: string; type: GameLog['type']; message: string; amount?: number; timestamp: number }`
  - `interface ViewSnapshot { v: 1; seq: number; at: number; ante: number; pot: number; giro: number; giriPerDealer: number | null; roundActive: boolean; dealerId: string | null; challengerId: string | null; allInAllowed: boolean; minBet: number; players: ViewPlayer[]; recent: ViewLog[] }`
  - `buildSnapshot(state: GameState, challengerId: string, seq: number, at: number): ViewSnapshot` (`challengerId` vuoto → `null`; `recent` = le ultime `RECENT_LOGS` voci, più recenti prima; `players` nell'ordine del tavolo, tutti, anche `away`)
  - `serializeSnapshot(s: ViewSnapshot): string`
  - `type ParsedSnapshot = { ok: true; snapshot: ViewSnapshot } | { ok: false; reason: 'invalid' | 'newer' }`
  - `parseSnapshot(json: string): ParsedSnapshot`
  - `isExpired(s: ViewSnapshot, now: number): boolean`

- [ ] **Step 1: Scrivere i test (falliscono)** in `sync/snapshot.test.ts`, con stati creati come in `stats.test.ts` (`createGameState(names, 0.2, DEFAULT_RULES, () => \`p${++n}\`)` e `createGameStore` con `save` finto). Test, con questi nomi e queste asserzioni:
  - `balances and pot in the snapshot add up to zero after antes and hands`: dopo `collectAntes` e un `playHand`, `sum(players.balance) + pot` è ≈ 0 (`isApproximatelyZero`).
  - `lists every player in table order, including those who left`: un giocatore con `away: true` compare con `away: true` e il suo saldo resta.
  - `keeps only the latest ten log entries, newest first`.
  - `an empty challenger id becomes null`.
  - `carries the rules a viewer needs`: `allInAllowed` e `minBet` coincidono con `isAllInAllowed(state)` / `minimumBet(ante, pot)`; `giro === state.gameRound`.
  - `never leaks internal state`: `Object.keys(snapshot).sort()` è esattamente l'elenco dei campi di `ViewSnapshot`; il JSON serializzato non contiene le stringhe `"history"`, `"firstDealerId"`, `"playersPlayedThisRound"`, `"movements"`.
  - `a table of 12 players with long names stays under SNAPSHOT_MAX_CHARS` (nomi da 20 caratteri, 10 voci di storico).
  - `parse round-trips a built snapshot`.
  - `parse rejects what is not a snapshot`: stringa non JSON, `null`, `{}`, `v` mancante, `players` non array, un giocatore con `balance` stringa, `pot` `NaN` serializzato come `null` → `{ ok: false, reason: 'invalid' }`.
  - `parse flags a newer format`: `v: 2` (con il resto qualsiasi) → `reason: 'newer'`.
  - `isExpired is true after twelve hours and false before`.

- [ ] **Step 2: Eseguire** `npx vitest run sync/snapshot.test.ts` → FAIL (modulo mancante).

- [ ] **Step 3: Implementare** `sync/snapshot.ts` con le firme sopra. `parseSnapshot` valida ogni campo e ogni elemento degli array (tipi, numeri finiti, stringhe) e restituisce una copia ripulita dei soli campi noti; mai eccezioni. Il controllo di versione viene **prima** della validazione del resto.

- [ ] **Step 4: Eseguire** `npx vitest run sync/snapshot.test.ts` → PASS.

- [ ] **Step 5: Commit** — `git add -- sync/snapshot.ts sync/snapshot.test.ts && git commit -m "Build and parse the snapshot a viewer sees" -- sync/snapshot.ts sync/snapshot.test.ts`

---

### Task 2: Stanza, link e memoria del dispositivo

**Files:**
- Create: `sync/room.ts`
- Test: `sync/room.test.ts`

**Interfaces:**
- Consumes: `SyncChannel` (Task 3: serve solo il tipo, per `endHosting`; dichiararlo con `import type`).
- Produces:
  - `newRoomId(): string` (`crypto.randomUUID()`)
  - `isRoomId(s: string): boolean` (UUID v4, minuscolo o maiuscolo)
  - `watchUrl(roomId: string, baseHref: string): string` → `<baseHref>#/guarda/<roomId>`
  - `type WatchRoute = { kind: 'none' } | { kind: 'watch'; roomId: string } | { kind: 'invalid' }`
  - `parseWatchHash(hash: string): WatchRoute` (`''` e `#/` → `none`; `#/guarda/<GUID>` → `watch` con id minuscolo; qualunque altro `#/guarda/…` → `invalid`)
  - `type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>`
  - `HOSTED_ROOM_KEY = '7-e-mezzo:condivisione'`, `loadHostedRoom(storage?): string | null`, `saveHostedRoom(id, storage?)`, `clearHostedRoom(storage?)`
  - `identityKey(roomId): string` = `'7-e-mezzo:chi-sei:' + roomId`, `loadIdentity(roomId, storage?): string | null`, `saveIdentity(roomId, playerId, storage?)`
  - `endHosting(channel: SyncChannel | null, storage?): Promise<void>`: legge la stanza ospitata; se c'è, `channel?.closeRoom(id)` (errori ignorati) e poi `clearHostedRoom`; senza stanza non fa nulla.
  - Tutte le funzioni con storage non lanciano mai (storage assente o che solleva eccezioni → comportamento "vuoto"), come `storage.ts`.

- [ ] **Step 1: Test (falliscono)** in `sync/room.test.ts`, con uno storage finto in memoria:
  - `new room ids are distinct version-4 GUIDs` (`isRoomId` vero; due id diversi).
  - `isRoomId rejects anything else`: `''`, `'abc'`, un UUID con una cifra in meno, un UUID v1.
  - `watchUrl puts the room after the hash under the app base`: `watchUrl(id, 'https://x.github.io/7-e-Mezzo/')` = `https://x.github.io/7-e-Mezzo/#/guarda/<id>`.
  - `parseWatchHash`: `''`, `'#'`, `'#/'` → `none`; hash valido → `watch` (anche con lettere maiuscole, id restituito in minuscolo); `'#/guarda/'`, `'#/guarda/xyz'`, `'#/guarda/<id>/extra'` → `invalid`.
  - `hosted room round-trips and clears`; `loadHostedRoom` ignora un valore che non è un GUID.
  - `identity is remembered per room`; stanza diversa → `null`.
  - `storage that throws never breaks anything` (tutte le funzioni).
  - `endHosting closes the stored room and forgets it`; `endHosting with no stored room does nothing`; `endHosting forgets the room even when the channel refuses to close it`; `endHosting with no channel still forgets the room`.

- [ ] **Step 2: Eseguire** `npx vitest run sync/room.test.ts` → FAIL.

- [ ] **Step 3: Implementare** `sync/room.ts` con le firme sopra (stesso schema di `defaultStorage()` di `settings.ts` per lo storage predefinito).

- [ ] **Step 4: Eseguire** → PASS.

- [ ] **Step 5: Commit** — `git add -- sync/room.ts sync/room.test.ts && git commit -m "Room ids, watch links and what the device remembers" -- sync/room.ts sync/room.test.ts`

---

### Task 3: Il canale e il canale locale

**Files:**
- Create: `sync/channel.ts`, `sync/localChannel.ts`, `sync/channel.contract.ts`
- Test: `sync/localChannel.test.ts`

**Interfaces:**
- Produces:
  - `type ChannelStatus = 'connecting' | 'live' | 'offline'`
  - `interface RoomHandlers { onJson(json: string | null): void; onStatus(status: ChannelStatus): void }` (`null` = la stanza non esiste o è stata cancellata)
  - `interface SyncChannel { publish(roomId: string, json: string): Promise<void>; closeRoom(roomId: string): Promise<void>; watch(roomId: string, handlers: RoomHandlers): () => void }`
    - `publish` crea la stanza alla prima chiamata, la aggiorna dopo; **rifiuta** (promessa respinta) se la stanza appartiene a un altro dispositivo o se il servizio la rifiuta. Non lancia in modo sincrono.
    - `closeRoom` cancella la stanza (non fa nulla se non è del chiamante o non esiste); chi guarda riceve `onJson(null)`.
    - `watch` emette subito lo stato attuale (`onJson` con il JSON o `null`) e poi a ogni cambiamento; la funzione restituita smette di ascoltare.
  - `interface LocalBackend { get(key: string): string | null; set(key: string, value: string): void; remove(key: string): void; subscribe(listener: (key: string) => void): () => void }`
  - `memoryBackend(): LocalBackend` (più canali sullo stesso backend si vedono tra loro, in modo sincrono)
  - `browserBackend(): LocalBackend` (su `localStorage`, ascolta l'evento `storage` delle altre schede; **e** notifica anche la scheda corrente quando scrive)
  - `createLocalChannel(opts: { backend: LocalBackend; deviceId: string }): SyncChannel` (valore salvato per stanza: JSON `{ owner: deviceId, json }`, chiave `'7-e-mezzo:canale-locale:' + roomId`; stato sempre `'live'`)
  - `runChannelContract(name: string, make: () => { host: SyncChannel; other: SyncChannel; viewer: SyncChannel })` in `sync/channel.contract.ts`: registra i test di contratto con `describe`/`it` di vitest. `host` e `other` sono due dispositivi diversi.

- [ ] **Step 1: Test (falliscono)**: `sync/localChannel.test.ts` chiama `runChannelContract('local channel', …)` con tre canali su un `memoryBackend()` condiviso (id dispositivo diversi). Il contratto prova:
  - `a viewer sees the latest published json`
  - `watching a room that does not exist gives null`
  - `the viewer is told about every later publish`
  - `closing the room tells viewers null and the room is gone`
  - `another device cannot publish to a room it does not own` (promessa respinta, il contenuto resta quello del proprietario)
  - `another device cannot close a room it does not own`
  - `unsubscribing stops the updates`
  - `a room can be created again after it was closed`
  - `status is reported` (almeno una chiamata a `onStatus`, e mai un valore fuori da `ChannelStatus`).

- [ ] **Step 2: Eseguire** `npx vitest run sync/localChannel.test.ts` → FAIL.

- [ ] **Step 3: Implementare** `sync/channel.ts`, `sync/channel.contract.ts`, `sync/localChannel.ts`. `browserBackend` non deve toccare `window` finché non è chiamata (il modulo si importa anche in node).

- [ ] **Step 4: Eseguire** → PASS.

- [ ] **Step 5: Commit** — `git add -- sync/channel.ts sync/channel.contract.ts sync/localChannel.ts sync/localChannel.test.ts && git commit -m "Sync channel contract with a local channel for tests" -- sync/channel.ts sync/channel.contract.ts sync/localChannel.ts sync/localChannel.test.ts`

---

### Task 4: HostSync (il telefono del banco)

**Files:**
- Create: `sync/hostSync.ts`
- Test: `sync/hostSync.test.ts`

**Interfaces:**
- Consumes: `SyncChannel` (Task 3), `buildSnapshot`, `serializeSnapshot` (Task 1), `GameState`.
- Produces:
  - `type HostStatus = 'starting' | 'live' | 'error'`
  - `interface HostSyncOptions { channel: SyncChannel; roomId: string; now?: () => number; throttleMs?: number /* default 300 */; onStatus?: (s: HostStatus) => void }`
  - `class HostSync { constructor(opts: HostSyncOptions); update(state: GameState, challengerId: string): void; stop(): void; close(): Promise<void> }`
    - `update` non lancia mai e non aspetta la rete. La prima chiamata pubblica subito; le successive entro `throttleMs` si fondono in **una sola** pubblicazione finale con l'ultimo stato (raggruppamento con coda). `seq` parte da `now()` e cresce di 1 a ogni pubblicazione.
    - Se `publish` viene respinta → `onStatus('error')`; la pubblicazione successiva (alla prossima `update`) riprova; dopo un successo → `'live'`.
    - `stop()` ferma timer e pubblicazioni future senza toccare la stanza (smontaggio del componente). `close()` fa `stop()` e poi `channel.closeRoom(roomId)`; non lancia mai.

- [ ] **Step 1: Test (falliscono)** in `sync/hostSync.test.ts` con `vi.useFakeTimers()`, un canale finto che registra le `publish` e può essere fatto fallire, e uno stato da `createGameState`:
  - `the first update is published at once`.
  - `updates inside the window are merged into one publish carrying the latest state` (3 `update` con piatti diversi → 1 publish immediata + 1 dopo `throttleMs`, l'ultima con il piatto dell'ultimo `update`).
  - `seq grows with every publish` (parsando i JSON con `parseSnapshot`).
  - `a refused publish reports error and the next update retries` (`onStatus`: `'starting'` → `'error'` → `'live'`).
  - `a publish that throws synchronously never reaches the caller`.
  - `update after stop publishes nothing`.
  - `close removes the room and later updates publish nothing`.
  - `close never throws even if the channel refuses`.
  - `the game does not wait: update returns before the publish settles` (canale la cui `publish` non si risolve mai: `update` ritorna e la seconda `update` non si blocca).

- [ ] **Step 2: Eseguire** `npx vitest run sync/hostSync.test.ts` → FAIL.

- [ ] **Step 3: Implementare** `sync/hostSync.ts`.

- [ ] **Step 4: Eseguire** → PASS.

- [ ] **Step 5: Commit** — `git add -- sync/hostSync.ts sync/hostSync.test.ts && git commit -m "Publish snapshots from the dealer's phone without ever blocking the game" -- sync/hostSync.ts sync/hostSync.test.ts`

---

### Task 5: Firebase, configurazione e caricamento differito

**Files:**
- Create: `sync/syncConfig.ts`, `sync/loadChannel.ts`, `sync/firebaseChannel.ts`, `firebase/database.rules.json`, `firebase/SETUP.md`
- Modify: `package.json`, `package-lock.json` (dipendenza `firebase`)
- Test: `sync/loadChannel.test.ts`

**Interfaces:**
- Consumes: `SyncChannel`, `createLocalChannel`, `browserBackend` (Task 3).
- Produces:
  - `FIREBASE_CONFIG: FirebaseOptions | null` (committato come `null`, con commento che dice di incollare la configurazione web del progetto — è pubblica — dopo aver seguito `firebase/SETUP.md`); `FirebaseOptions` è il tipo di `firebase/app`, importato con `import type`.
  - `LOCAL_CHANNEL_FLAG = '7-e-mezzo:canale'` (valore `'locale'`)
  - `chooseBackend(config: unknown | null, devLocal: boolean): 'firebase' | 'local' | null` (`devLocal` ha precedenza; `null` se non c'è né configurazione né flag)
  - `syncAvailable(): boolean` = `chooseBackend(FIREBASE_CONFIG, devLocalEnabled()) !== null`, dove `devLocalEnabled()` è vero solo se `import.meta.env.DEV` **e** `localStorage[LOCAL_CHANNEL_FLAG] === 'locale'` (letto con try/catch)
  - `loadChannel(): Promise<SyncChannel | null>`: `import()` differito del canale scelto (memorizza la promessa), `null` se `syncAvailable()` è falso
  - `createFirebaseChannel(config: FirebaseOptions): SyncChannel` — percorso `rooms/<roomId>` con `{ owner: <uid anonimo>, snapshot: <json string>, updatedAt: serverTimestamp }`; `publish` fa prima `signInAnonymously` (una volta, memorizzata) poi `set`; `closeRoom` fa `remove`; `watch` si abbona a `rooms/<id>/snapshot` (`onValue` → `onJson(val ?? null)`) e a `.info/connected` (`true` → `'live'`, `false` → `'offline'`), **senza** accesso anonimo per chi guarda; ogni errore dell'SDK in `watch` diventa `onStatus('offline')`.
  - `firebase/database.rules.json` come in Step 3.

- [ ] **Step 1: Test (falliscono)** in `sync/loadChannel.test.ts` (solo la parte pura): `chooseBackend(null, false)` → `null`; `chooseBackend({ apiKey: 'x' }, false)` → `'firebase'`; `chooseBackend(null, true)` → `'local'`; `chooseBackend({ apiKey: 'x' }, true)` → `'local'`; `syncAvailable()` è `false` in un ambiente senza flag e con `FIREBASE_CONFIG` `null`.

- [ ] **Step 2: Eseguire** `npx vitest run sync/loadChannel.test.ts` → FAIL.

- [ ] **Step 3: Implementare.**
  - `npm install firebase`; importare solo `firebase/app`, `firebase/auth`, `firebase/database` (moduli, mai `firebase/compat`).
  - `sync/syncConfig.ts`, `sync/loadChannel.ts` (con `if (import.meta.env.DEV)` attorno all'`import()` del canale locale, in modo che il bundle di produzione non lo contenga), `sync/firebaseChannel.ts`.
  - `firebase/database.rules.json`, con questo contenuto:
    ```json
    {
      "rules": {
        ".read": false,
        ".write": false,
        "rooms": {
          "$room": {
            ".read": true,
            ".write": "auth != null && (!data.exists() || data.child('owner').val() === auth.uid)",
            ".validate": "$room.matches(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/) && newData.hasChildren(['owner','snapshot','updatedAt']) && newData.child('owner').val() === (data.exists() ? data.child('owner').val() : auth.uid)",
            "owner": { ".validate": "newData.isString()" },
            "snapshot": { ".validate": "newData.isString() && newData.val().length <= 20000" },
            "updatedAt": { ".validate": "newData.isNumber()" },
            "$other": { ".validate": false }
          }
        }
      }
    }
    ```
    (nessuna lettura di `rooms`: le stanze non si possono elencare; il limite di 20000 è `SNAPSHOT_MAX_CHARS`).
  - `firebase/SETUP.md`: passi **manuali** per chi possiede il progetto (non eseguibili dall'agente): creare un progetto Firebase; abilitare Realtime Database (modalità bloccata) e incollare `firebase/database.rules.json` nelle regole; abilitare l'accesso **anonimo** in Authentication; aggiungere i domini autorizzati (`localhost` e il dominio GitHub Pages dell'app); registrare un'app web e copiare la configurazione in `sync/syncConfig.ts`; impostare un avviso di budget/quota; verificare nel "Rules Playground" i quattro casi della checklist (lettura di una stanza esistente: consentita; lettura di `rooms`: negata; scrittura non autenticata: negata; scrittura di un secondo utente su una stanza altrui: negata; scrittura con `snapshot` più lungo di 20000 caratteri: negata). Dichiarare che le stanze abbandonate **non** si cancellano da sole: pulirle dalla console (`rooms`), e che il piano gratuito e i suoi limiti vanno verificati al momento della configurazione.

- [ ] **Step 4: Eseguire** `npx vitest run sync/loadChannel.test.ts` → PASS; poi `npx tsc` → nessun errore.

- [ ] **Step 5: Commit** — `git add -- sync/syncConfig.ts sync/loadChannel.ts sync/loadChannel.test.ts sync/firebaseChannel.ts firebase package.json package-lock.json && git commit -m "Firebase channel, access rules and lazy loading" -- sync/syncConfig.ts sync/loadChannel.ts sync/loadChannel.test.ts sync/firebaseChannel.ts firebase package.json package-lock.json`

  **Nota per chi esegue:** finché `FIREBASE_CONFIG` è `null` la funzione resta spenta (nessun pulsante "Condividi partita" in produzione); si attiva compilando la configurazione, che richiede i passi manuali di `firebase/SETUP.md`. I task 6–8 si provano interamente con il canale locale.

---

### Task 6: La pagina "guarda"

**Files:**
- Create: `sync/watchState.ts`, `sync/useWatch.ts`, `components/WatchView.tsx`
- Modify: `App.tsx`
- Test: `sync/watchState.test.ts`

**Interfaces:**
- Consumes: `ViewSnapshot`, `parseSnapshot`, `isExpired` (Task 1); `ChannelStatus`, `SyncChannel` (Task 3); `parseWatchHash`, `loadIdentity`, `saveIdentity` (Task 2); `loadChannel` (Task 5); `PlayerStrip`, `balanceTone` (`components/PlayerStrip.tsx`); `useWakeLock` (`tavolo/useWakeLock.ts`).
- Produces:
  - `type WatchPhase = 'connecting' | 'live' | 'offline' | 'ended' | 'newer' | 'invalid'`
  - `interface WatchState { phase: WatchPhase; snapshot: ViewSnapshot | null; receivedAt: number | null }`
  - `initialWatch: WatchState` (fase `connecting`, niente istantanea)
  - `applyJson(state: WatchState, json: string | null, now: number): WatchState` — `null`: se c'era già un'istantanea → `ended` (la tiene), altrimenti `ended` senza istantanea; JSON valido e non scaduto → `live`, `receivedAt = now`; scaduto → `ended`; `newer` → fase `newer` (tiene l'ultima buona); non valido → resta com'è se c'è un'istantanea buona, altrimenti `invalid`. Dopo `ended` un JSON valido e non scaduto riporta a `live` (il banco ha ricreato la stanza).
  - `applyStatus(state: WatchState, status: ChannelStatus): WatchState` — `offline` → fase `offline` solo se c'è un'istantanea e non è `ended`/`newer`; `live` → torna `live` se c'è un'istantanea e la fase era `offline`; `connecting` non cambia nulla dopo il primo dato.
  - `staleSeconds(state: WatchState, now: number): number | null` (secondi dall'ultimo aggiornamento ricevuto, solo in fase `offline`)
  - `useWatch(roomId: string): WatchState & { now: number }` (collega `loadChannel().watch`, fa avanzare `now` ogni secondo solo se `offline`; se `loadChannel()` è `null` → fase `ended` senza istantanea)
  - `WatchView: React.FC<{ roomId: string | null }>` (`null` = link non valido)

- [ ] **Step 1: Test (falliscono)** in `sync/watchState.test.ts`, con istantanee costruite da `buildSnapshot`:
  - `starts connecting with nothing to show`.
  - `a valid snapshot makes it live and remembers when it arrived`.
  - `null before any data means the room does not exist or is over` (fase `ended`, niente istantanea).
  - `null after data keeps the last snapshot and ends`.
  - `a newer format asks for a refresh but keeps the last good snapshot`.
  - `garbage keeps the last good snapshot; with none it is invalid`.
  - `a snapshot older than twelve hours counts as ended`.
  - `going offline keeps the snapshot and counts the seconds since the last update`.
  - `coming back online resumes live`.
  - `status changes cannot revive an ended room`.
  - `a valid snapshot after ended brings it back to live`.

- [ ] **Step 2: Eseguire** `npx vitest run sync/watchState.test.ts` → FAIL.

- [ ] **Step 3: Implementare** `sync/watchState.ts` e `sync/useWatch.ts` (hook sottile, nessuna regola).

- [ ] **Step 4: Eseguire** → PASS.

- [ ] **Step 5: Implementare** `components/WatchView.tsx` e il percorso in `App.tsx`:
  - `WatchView` è caricata con `React.lazy` da `App.tsx` dentro `<Suspense>` (testo "Carico la partita…"); `App.tsx` legge `parseWatchHash(location.hash)` all'avvio e a ogni `hashchange`; con `watch`/`invalid` mostra `WatchView` e **non** carica la partita salvata né mostra "Riprendi" (gli `useState` e gli effetti esistenti restano prima del ritorno anticipato, per non cambiare l'ordine degli hook).
  - Contenuto (nello stile delle schermate attuali: `font-sans`, `text-felt-text`, `font-display` per nomi e cifre):
    - **"Chi sei?"** quando `loadIdentity(roomId)` è vuoto o non è tra i `players` dell'istantanea: elenco di pulsanti con i nomi (anche chi è `away`, marcato "uscito"); la scelta si salva con `saveIdentity`.
    - **Il tuo saldo** in grande (`formatBalance`, colore da `balanceTone`), con il nome e un pulsante "Non sei tu?" che riapre la scelta.
    - Riga di stato: "In diretta" · "Non aggiornato da N s" (da `staleSeconds`) · ultimo aggiornamento alle HH:MM (da `snapshot.at`, `Intl.DateTimeFormat('it-IT', …)`).
    - Piatto (`formatEuro`), "Banco: <nome>", "Giro N" (con "di M" se `giriPerDealer`), "Tocca a <nome>" se `challengerId`.
    - Tutto il tavolo con `PlayerStrip` (solo i giocatori non `away`; `played` = ids con `played: true`; `cardRef` che non fa nulla) e, sotto, "Usciti: Nome +3,20 €, …" se ce ne sono.
    - "Ultime mani": le voci `recent` (messaggio + importo con segno quando c'è).
    - Stati senza istantanea: `ended` → "La partita non esiste o è finita."; `invalid` o `roomId === null` → "Questo link non è valido."; `newer` → "Questa pagina è vecchia: aggiornala per vedere la partita." con pulsante "Aggiorna" (`location.reload()`); `connecting` → "Mi collego…".
    - `useWakeLock(true)`. Nessun import dello store, dei suoni o del piatto.
  - Il pulsante "Non sei tu?" e ogni pulsante ≥ 44 px.

- [ ] **Step 6: Verifica** `npx tsc` (nessun errore) e `npx vitest run` (tutto verde).

- [ ] **Step 7: Commit** — `git add -- sync/watchState.ts sync/watchState.test.ts sync/useWatch.ts components/WatchView.tsx App.tsx && git commit -m "Watch page: the player's own balance and the table, live" -- sync/watchState.ts sync/watchState.test.ts sync/useWatch.ts components/WatchView.tsx App.tsx`

  **Nota per chi esegue:** `App.tsx` ha modifiche di altre sessioni: prima di `git add` controllare con `git diff -- App.tsx` che nel commit finiscano solo le righe di questo task (se ci sono altre modifiche non committate, usare `git add -p -- App.tsx`).

---

### Task 7: "Condividi partita" sul telefono del banco

**Files:**
- Create: `components/QrCode.tsx`, `components/SharePanel.tsx`, `sync/useSharing.ts`
- Modify: `components/ActiveGame.tsx`, `App.tsx`, `package.json`, `package-lock.json` (dipendenza `qrcode-generator`)

**Interfaces:**
- Consumes: `HostSync`, `HostStatus` (Task 4); `newRoomId`, `watchUrl`, `loadHostedRoom`, `saveHostedRoom`, `endHosting` (Task 2); `loadChannel`, `syncAvailable` (Task 5); `GameState`.
- Produces:
  - `useSharing(state: GameState, challengerId: string): { available: boolean; roomId: string | null; status: 'off' | HostStatus; start(): Promise<void>; stop(): Promise<void> }`
    - `available` = `syncAvailable()`.
    - All'avvio, se `loadHostedRoom()` c'è, riprende la stessa stanza (nuovo `HostSync`, nessun avviso: il consenso è stato dato per questa partita).
    - `start()`: `newRoomId()` → `saveHostedRoom` → canale da `loadChannel()` → `HostSync`; con canale `null` stato `'error'`.
    - Un effetto su `[state, challengerId]` chiama `hostSync.update(state, challengerId)`.
    - `stop()`: `hostSync.close()`, `clearHostedRoom()`, stato `'off'`.
    - Allo smontaggio: `hostSync.stop()` (la stanza resta, serve per riprendere).
  - `QrCode: React.FC<{ text: string; size?: number }>`: carica `qrcode-generator` con `import()` e disegna un `<svg>` di `<rect>` (mai `dangerouslySetInnerHTML`), contrasto pieno (scuro su bianco, con bordo bianco di 4 moduli), `aria-label="Codice QR del link alla partita"`.
  - `SharePanel: React.FC<{ roomId: string | null; status: 'off' | HostStatus; onStart(): void; onStop(): void; onClose(): void }>`: finestra come `HistoryPanel`:
    - `off`: l'avviso (testo esatto nei vincoli globali) e i pulsanti "Annulla" / "Condividi".
    - acceso: link (`watchUrl(roomId, new URL(import.meta.env.BASE_URL, location.origin).href)`) in un campo di sola lettura, pulsante "Copia il link" (`navigator.clipboard.writeText`, conferma "Copiato"), "Condividi…" se c'è `navigator.share`, il QR, la riga di stato ("In diretta" / "Collegamento in corso…" / "Non riesco a pubblicare: la partita continua lo stesso") e "Smetti di condividere".
  - `App.tsx`: `handleExit` e `handleNewGame` chiamano `endHosting(await loadChannel())` (senza aspettare: `void`); all'avvio, se `loadGame()` è `null`, si chiama `endHosting` una volta (stanza rimasta senza partita).

- [ ] **Step 1: Implementare** le tre parti sopra, e in `ActiveGame.tsx`: `const sharing = useSharing(gameState, selectedChallengerId)`; nel menu, **solo se `sharing.available`**, la voce `role="menuitem"` "Condividi partita" (con "· in diretta" accanto quando `status === 'live'`) che apre `SharePanel`; stato `showShare` accanto agli altri. Nessuna regola in `ActiveGame`: `useSharing` riceve solo `gameState` e `selectedChallengerId`.

- [ ] **Step 2: Installare** `npm install qrcode-generator`.

- [ ] **Step 3: Verifica** `npx tsc` (nessun errore) e `npx vitest run` (tutto verde). Controllo manuale con `npm run dev`: in console del browser `localStorage.setItem('7-e-mezzo:canale', 'locale')`, ricaricare, iniziare una partita, aprire Menu → "Condividi partita": compare l'avviso; dopo "Condividi" compaiono link e QR; in un'altra scheda lo stesso link mostra la partita (la prova automatica è nel Task 8).

- [ ] **Step 4: Commit** — `git add -- components/QrCode.tsx components/SharePanel.tsx sync/useSharing.ts components/ActiveGame.tsx App.tsx package.json package-lock.json && git commit -m "Share the game from the dealer's menu" -- components/QrCode.tsx components/SharePanel.tsx sync/useSharing.ts components/ActiveGame.tsx App.tsx package.json package-lock.json`

  **Nota per chi esegue:** `ActiveGame.tsx` e `App.tsx` possono avere modifiche non committate di altre sessioni: committare solo le righe di questo task (`git diff` prima, `git add -p` se serve).

---

### Task 8: Prova nel browser, peso del pacchetto, documentazione

**Files:**
- Create: `e2e/condivisione.spec.ts`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: l'interfaccia dei task 6–7. Il canale locale si abilita con `context.addInitScript(() => localStorage.setItem('7-e-mezzo:canale', 'locale'))`.

- [ ] **Step 1: Scrivere i test e2e** in `e2e/condivisione.spec.ts` (copiare in testa il piccolo `openSetup`/`startGame` di `e2e/game.spec.ts`; stesso `APP = '/7-e-Mezzo/'`). Un contesto con due pagine (`host`, `viewer`), flag locale impostato prima di caricare:
  - `a player watches the table live`: l'host avvia con `players: ['Anna', 'Bruno']` e ante `0.20`, apre Menu → "Condividi partita", accetta l'avviso, legge il link dal campo; il `viewer` lo apre, sceglie "Bruno" in "Chi sei?" e vede il saldo `−0,20 €` e il piatto `0,40 €`; l'host gioca una mano (`Aggiungi 0,20 €`, `Vince il banco`) → il `viewer` mostra `−0,40 €` e piatto `0,60 €` **senza ricaricare**; l'host preme "Annulla l'ultima mossa" → il `viewer` torna a `−0,20 €`.
  - `the viewer remembers who you are after a reload` e `leaving the table closes the room`: l'host esce dalla partita (Esci → conferma) → il `viewer` mostra "La partita non esiste o è finita."
  - `a bad link says so instead of failing`: `#/guarda/non-valido` → "Questo link non è valido."; un GUID valido di una stanza mai creata → "La partita non esiste o è finita."
  - `the dealer's page keeps the same room after a reload`: ricaricando la pagina dell'host e riprendendo la partita, il pannello mostra lo stesso link.
  - `players who leave stay visible to the viewer`: usare il passo "Chi entra, chi esce?" già nell'app per far uscire un giocatore e verificare che il `viewer` lo mostri sotto "Usciti" (se il flusso richiede passi lunghi, usare gli helper già presenti in `e2e/game.spec.ts` per arrivare al passaggio di banco).

- [ ] **Step 2: Eseguire** `npm run test:e2e -- condivisione.spec.ts` → i test passano (se falliscono per l'interfaccia, correggere nei file dei task 6–7, non nei test, salvo errori di selettore).

- [ ] **Step 3: Verificare il peso del pacchetto.** Eseguire `npm run build`, poi `Select-String -Path dist/assets/index-*.js -Pattern 'firebaseio'` → **nessuna corrispondenza**, e `Get-ChildItem dist/assets` mostra un chunk separato per `firebase` e uno per `qrcode`. Se il chunk principale contiene firebase, correggere i punti in cui è importato in modo statico.

- [ ] **Step 4: Eseguire tutto**: `npm test`, `npm run test:e2e`, `npm run build` → verdi.

- [ ] **Step 5: Aggiornare `CLAUDE.md`** (sezione Architecture): un paragrafo su `sync/` (istantanea, `HostSync`, `SyncChannel` con canale Firebase e canale locale, pagina "guarda" su `#/guarda/<GUID>`, chiavi `localStorage` `7-e-mezzo:condivisione` e `7-e-mezzo:chi-sei:<stanza>`, caricamento differito, `firebase/SETUP.md`, la funzione resta spenta finché `FIREBASE_CONFIG` è `null`, flag di sviluppo `7-e-mezzo:canale`).

- [ ] **Step 6: Commit** — `git add -- e2e/condivisione.spec.ts CLAUDE.md && git commit -m "Browser test for the shared table; document the sync layer" -- e2e/condivisione.spec.ts CLAUDE.md`

---

## Self-review

**Copertura della specifica (Fase 1):**
- Condivisione a scelta consapevole, spenta di default, con avviso → Task 7 (`SharePanel`, `useSharing`).
- Codice stanza GUID, link e QR con solo il link → Task 2, 7.
- Dati minimi e istantanea derivata → Task 1 (test "never leaks internal state").
- Scadenza: cancellazione con "Esci"/"Smetti"/"Nuova partita"/avvio senza partita, 12 ore lato visore → Task 2 (`endHosting`), 6, 7; limite dichiarato per le stanze abbandonate → `firebase/SETUP.md`.
- Regole di accesso (lettura solo con il GUID, scrittura solo dal creatore, dimensione limitata, nessun elenco) → Task 5, con checklist manuale (l'emulatore delle regole richiede strumenti non presenti: scelta consapevole).
- Pagina "guarda": "Chi sei?", saldo in evidenza, tavolo, ultime mani, stato "In diretta"/"Non aggiornato", fine partita, schermo acceso → Task 6.
- Il gioco non aspetta la rete → Task 4.
- Caricamento differito → Task 5, verifica nel Task 8.
- Annulla, cambio giocatori, "uscito", sbancato seguono da soli perché l'istantanea è ricostruita a ogni stato → Task 1, e2e Task 8.
- Fase 2 (proposte) e Fase 3 (QR offline, scartata): fuori da questo piano.
- "N telefoni collegati" (spec: "se il servizio lo permette"): **non incluso**; richiederebbe che chi guarda scriva sul database e quindi nuove regole. Va deciso con la Fase 2, che ha comunque bisogno di scritture da chi guarda.

**Coerenza dei tipi:** `ViewSnapshot`/`buildSnapshot`/`parseSnapshot` (Task 1) sono usati con gli stessi nomi nei task 4 e 6; `SyncChannel`, `RoomHandlers`, `ChannelStatus` (Task 3) negli altri; `HostStatus` (Task 4) in `useSharing`/`SharePanel` (Task 7); `endHosting` accetta `SyncChannel | null` e `loadChannel()` restituisce `Promise<SyncChannel | null>`.

**Scelte mie (da controllare):** raggruppamento a 300 ms; 10 voci di storico; `qrcode-generator` e `firebase` modulare come dipendenze; canale locale solo in sviluppo (`import.meta.env.DEV` + flag) per le prove nel browser; chi guarda non fa accesso anonimo; la configurazione Firebase si committa nel codice (è pubblica) invece che passare dalla CI.
