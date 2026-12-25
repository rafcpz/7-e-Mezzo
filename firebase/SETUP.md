# Configurare Firebase per "Condividi partita"

Questi passi sono **manuali** e li fa il proprietario del progetto. Finché non sono fatti,
`FIREBASE_CONFIG` in `sync/syncConfig.ts` resta `null` e la funzione "Condividi partita"
non compare nell'app pubblicata.

La configurazione web di Firebase (chiave API, ecc.) è **pubblica per progettazione**: finisce nel
pacchetto che tutti scaricano. La sicurezza non sta nel nasconderla ma nelle **regole del database**
(`firebase/database.rules.json`), che al passo 3 vanno incollate e provate.

## Se il progetto è già configurato: le regole sono cambiate, **PUBBLICALE DI NUOVO**

L'ultima modifica aggiunge una mossa, `burn` («Brucia il 4»), tra quelle che un telefono può mandare. Ripeti il **passo 3**
(incolla tutto il file e "Pubblica") **prima di unire in `main`**. Il resto della configurazione non cambia, e il
database non va svuotato.

- regole nuove con l'app pubblicata oggi: per lei non cambia nulla;
- app nuova con le regole di prima: funziona tutto, tranne «Brucia il 4» da un telefono collegato, che resta senza
  risposta. Dal telefono al centro si brucia lo stesso.

Prima ancora, per giocare con le carte in app, erano stati aggiunti tre nodi: `hands` (la carta coperta di ognuno), `moves`
(le mosse) e `hosts` (il telefono al centro è collegato). Senza quelli il telefono al centro dice «Non riesco a dare le
carte: le regole di Firebase vanno aggiornate».

## 1. Creare il progetto

1. Vai su <https://console.firebase.google.com> e accedi con il tuo account Google.
2. "Aggiungi progetto", scegli un nome (per esempio `7-e-mezzo`).
3. Google Analytics non serve: puoi disattivarlo.

## 2. Abilitare il Realtime Database

1. Menu "Build" → "Realtime Database" → "Crea database".
2. Scegli la regione più vicina (per esempio `europe-west1`).
3. Avvia in **modalità bloccata** (tutto negato): le regole vere si incollano al passo successivo.

## 3. Incollare le regole

1. Nella scheda "Regole" del Realtime Database cancella il contenuto.
2. Incolla il contenuto di `firebase/database.rules.json` e premi "Pubblica".

Le regole fanno questo:

- **stanze** (`rooms/<codice>`): non si possono elencare; chi conosce il codice (un GUID) di una stanza può
  leggerla; solo un utente autenticato (anche in modo anonimo) può scrivere, e solo se la stanza è nuova o è sua;
  l'istantanea non può superare 20000 caratteri;
- **posti** (`claims/<codice>/<giocatore>`): dice quale telefono è quel giocatore (vi è scritto il suo utente
  anonimo). Un telefono autenticato scrive solo un posto libero, in una stanza che esiste, o il proprio, e solo col
  proprio utente; il posto di un altro non lo può né cambiare né cancellare. Chi ha la stanza può liberare
  qualsiasi posto. Ogni telefono autenticato che conosce il codice legge l'elenco (serve a "Chi sei?"). A liberare
  il posto quando il telefono si scollega è l'app, non il database;
- **proposte** (`proposals/<codice>/<utente>`): ogni telefono autenticato scrive solo la propria, solo se la
  stanza esiste e **solo per il giocatore di cui tiene il posto**; campi ammessi `playerId` (al massimo 64
  caratteri), `amountCents` (intero da 1 a 10000000), `seq`, `at` (non nel futuro); l'esito (`result`) lo scrive
  solo chi ha la stanza; chi ha la stanza legge tutta la lista, ogni telefono solo la sua;
- **telefoni collegati** (`viewers/<codice>/<utente>`): ogni telefono scrive solo la propria presenza (un orario,
  non nel futuro), e solo chi ha la stanza legge l'elenco;
- **carte coperte** (`hands/<codice>/<utente>`): le scrive solo chi ha la stanza e ognuna la legge **solo il telefono a
  cui è data**; nemmeno chi l'ha scritta le rilegge da qui;
- **mosse** (`moves/<codice>/<utente>`): dai le carte, punta, carta, sto, brucia il 4. Ogni telefono scrive solo la propria e solo per
  il giocatore di cui tiene il posto; le legge chi ha la stanza;
- **telefono al centro** (`hosts/<codice>`): un orario che scrive solo chi ha la stanza e che sparisce quando si scollega;
- **chiusura**: chi ha la stanza cancella stanza, proposte, presenze, posti, carte e mosse con un solo aggiornamento; ciò che
  resta di una stanza che non c'è più lo può solo cancellare chi è autenticato e ne conosce il codice;
- nessun nodo accetta "priorità" (un valore nascosto che sfuggirebbe ai limiti di grandezza).

**Cosa le regole non possono impedire:**

- chi ha il link può riempire la stanza di proposte e presenze, una per ogni account anonimo che si crea;
- per i **posti** basta un account solo: ne scrive quanti vuole, sotto identificativi di giocatori inventati, e
  ogni telefono che guarda se li scarica tutti. Sul piano gratuito non costa denaro, ma consuma la quota di dati
  scaricati e lo spazio. I posti presi da un'app ostile **restano anche dopo che se n'è andata**, finché la stanza
  non viene chiusa (o li cancelli a mano);
- chi ha il link può anche tenere occupati tutti i nomi (rimedio, per questo e per i posti inventati: "Smetti di
  condividere" e condividi di nuovo, con un link nuovo);
- chi ha il link e sceglie il nome di un giocatore **non collegato** riceve le sue carte coperte;
- chi possiede il telefono al centro può leggere il mazzo con gli strumenti del browser;
- chiunque abbia la configurazione pubblica può creare stanze proprie.

Le regole limitano la grandezza di ogni voce, non quante sono né quanto in fretta arrivano. Per questo servono
l'avviso di budget (passo 7) e un'occhiata ogni tanto al database.

## 4. Abilitare l'accesso anonimo

1. Menu "Build" → "Authentication" → "Inizia".
2. Scheda "Metodo di accesso" → "Anonimo" → abilita e salva.

Accedono in modo anonimo il telefono che tiene la partita e, dalla fase 2, **anche quelli che guardano** (per
tenere il proprio posto, proporre la puntata ed essere contati): nessuno vede schermate di accesso, e per la sola lettura della stanza
l'accesso non serve. Ogni nuovo browser crea un utente anonimo in Authentication → "Utenti"; si possono
cancellare a mano quando si vuole.

## 5. Domini autorizzati

In Authentication → "Impostazioni" → "Domini autorizzati" aggiungi:

- `localhost` (per provare in sviluppo);
- il dominio di GitHub Pages dell'app, cioè `<utente>.github.io` (solo il dominio, senza il
  percorso `/7-e-Mezzo/`). L'app è pubblicata su `https://<utente>.github.io/7-e-Mezzo/`.

## 6. Registrare l'app web e copiare la configurazione

1. Impostazioni progetto (icona dell'ingranaggio) → "Le tue app" → "Web" (`</>`) → registra l'app
   (Firebase Hosting non serve).
2. Copia l'oggetto `firebaseConfig` mostrato (`apiKey`, `authDomain`, `databaseURL`, `projectId`, ...).
   Assicurati che contenga `databaseURL`; se manca, copialo dalla pagina del Realtime Database.
3. Incollalo in `sync/syncConfig.ts` al posto di `null`:

   ```ts
   export const FIREBASE_CONFIG: FirebaseOptions | null = {
     apiKey: '...',
     authDomain: '...',
     databaseURL: '...',
     projectId: '...',
     appId: '...',
   };
   ```

## 7. Avviso di budget e quota

1. In Google Cloud Console (stesso progetto) → "Fatturazione" → "Budget e avvisi": crea un budget con
   avvisi via email anche a una soglia molto bassa.
2. **Verifica i limiti del piano gratuito al momento della configurazione**: sono quelli del
   Realtime Database (connessioni simultanee, GB archiviati, GB scaricati al mese) e possono
   cambiare. Controlla la pagina dei prezzi di Firebase e il tuo uso nella scheda "Utilizzo".

## 8. Provare le regole nel "Rules Playground"

Nella scheda "Regole" del Realtime Database apri il "Rules Playground" e verifica questi casi
(sostituisci `<GUID>` con un UUID v4 valido, per esempio `3f2b8c1e-5a4d-4e7b-9c0a-1d2e3f4a5b6c`):

1. **Lettura di una stanza esistente** (`/rooms/<GUID>`): **consentita**.
2. **Lettura di `rooms`** (`/rooms`): **negata** (le stanze non si elencano).
3. **Scrittura non autenticata** su `/rooms/<GUID>`: **negata**.
4. **Scrittura di un secondo utente** (autenticato con un altro uid) su una stanza già creata da
   un altro: **negata**.
5. **Scrittura con `snapshot` più lungo di 20000 caratteri**: **negata**.

Per posti, proposte e presenze il Playground usa i dati veri del database (e una scrittura simulata non salva
nulla), quindi prima prepara una stanza di prova nella scheda "Dati": `rooms/<GUID>` con `owner` = `banco`,
`snapshot` = `{}`, `updatedAt` = `1`; e `claims/<GUID>/p1` = `telefono1` (il posto del giocatore `p1`). Poi simula,
con l'accesso anonimo e l'UID indicato (la proposta di prova è
`{"playerId":"p1","amountCents":40,"seq":1000,"at":1}`):

6. **Scrittura della proposta** su `/proposals/<GUID>/telefono1` come `telefono1`: **consentita**.
7. La stessa scrittura come `telefono2`: **negata** (ognuno scrive solo la sua).
8. La stessa con `amountCents` `0` oppure `0.5`: **negata**.
9. La stessa con in più `"result":"accepted"`, come `telefono1`: **negata** (l'esito lo scrive solo il banco).
10. La stessa con `"playerId":"p2"`, su `/proposals/<GUID>/telefono1` come `telefono1`: **negata** (quel posto
    non è suo); `{"playerId":"p1",…}` su `/proposals/<GUID>/telefono2` come `telefono2`: **negata** (`p1` è di
    `telefono1`).
11. **Lettura di** `/proposals/<GUID>` come `banco`: **consentita**; come `telefono1`: **negata**.
12. **Scrittura** su `/proposals/<GUID>/telefono1` **senza accesso**: **negata**.
13. La proposta su un **altro** `<GUID>`, senza stanza: **negata**.
14. **Scrittura di** `1` su `/viewers/<GUID>/telefono1` come `telefono1`: **consentita**; **lettura** di
    `/viewers/<GUID>` come `telefono1`: **negata**, come `banco`: **consentita**.
15. **Lettura di** `/claims/<GUID>` come `telefono2`: **consentita**; **senza accesso**: **negata**.
16. **Scrittura di** `"telefono2"` su `/claims/<GUID>/p2` (libero) come `telefono2`: **consentita**; **di**
    `"telefono1"` sullo stesso posto, come `telefono2`: **negata** (ognuno scrive il proprio utente).
17. **Scrittura di** `"telefono2"` su `/claims/<GUID>/p1` come `telefono2`: **negata** (è occupato);
    **cancellazione** di `/claims/<GUID>/p1` come `telefono2`: **negata**, come `telefono1` o come `banco`:
    **consentita**.
18. **Scrittura di** `"telefono2"` sul posto di un **altro** `<GUID>`, senza stanza: **negata**.
19. **Scrittura di** `{"handId":"m1","playerId":"p1","card":"coppe-4"}` su `/hands/<GUID>/telefono1` come `banco`:
    **consentita**; come `telefono1` o `telefono2`: **negata**.
20. **Lettura di** `/hands/<GUID>/telefono1` come `telefono1`: **consentita**; come `telefono2`: **negata**. **Lettura
    di** `/hands/<GUID>` come `telefono1`: **negata**.
21. **Scrittura di** `{"playerId":"p1","step":3,"kind":"card","at":1}` su `/moves/<GUID>/telefono1` come `telefono1`:
    **consentita**; su `/moves/<GUID>/telefono2` come `telefono2`: **negata** (`p1` è di `telefono1`).
22. **Scrittura di** `1` su `/hosts/<GUID>` come `banco`: **consentita**; come `telefono1`: **negata**.

Alla fine cancella la stanza di prova dalla scheda "Dati" (`rooms` e `claims`).

Se anche uno solo di questi casi dà un risultato diverso, **non** unire in `main` (né, alla prima configurazione,
pubblicare la configurazione in `sync/syncConfig.ts`). Gli stessi casi, e altri, si provano in automatico con
l'emulatore: `npm run test:rules` (serve Java 25 o più recente).

## Manutenzione: stanze abbandonate

Le stanze **non si cancellano da sole**. L'app le cancella quando si esce, si inizia una nuova partita
o si smette di condividere, e all'avvio se non c'è più una partita salvata; ma se il telefono si
spegne o si chiude il browser prima, la stanza resta nel database, con le sue proposte. Ogni tanto apri la
console ("Realtime Database" → "Dati") ed elimina a mano le stanze vecchie: per ogni codice cancella la voce in
`rooms`, in `proposals`, in `hands` e `moves` e, se ci sono, in `viewers`, `claims` e `hosts` (presenze e posti di solito spariscono da soli
quando il telefono si scollega). Le voci degli altri nodi il cui codice non compare in `rooms`
si possono cancellare sempre.
