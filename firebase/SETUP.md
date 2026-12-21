# Configurare Firebase per "Condividi partita"

Questi passi sono **manuali** e li fa il proprietario del progetto. Finché non sono fatti,
`FIREBASE_CONFIG` in `sync/syncConfig.ts` resta `null` e la funzione "Condividi partita"
non compare nell'app pubblicata.

La configurazione web di Firebase (chiave API, ecc.) è **pubblica per progettazione**: finisce nel
pacchetto che tutti scaricano. La sicurezza non sta nel nasconderla ma nelle **regole del database**
(`firebase/database.rules.json`), che al passo 3 vanno incollate e provate.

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

Le regole fanno questo: le stanze non si possono elencare; chi conosce il codice (un GUID) di una
stanza può leggerla; solo un utente autenticato (anche in modo anonimo) può scrivere, e solo se la
stanza è nuova o è sua; l'istantanea non può superare 20000 caratteri.

## 4. Abilitare l'accesso anonimo

1. Menu "Build" → "Authentication" → "Inizia".
2. Scheda "Metodo di accesso" → "Anonimo" → abilita e salva.

Solo chi tiene la partita accede (in modo anonimo); chi guarda non fa nessun accesso.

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

Se anche uno solo di questi casi dà un risultato diverso, **non** pubblicare la configurazione in
`sync/syncConfig.ts`.

## Manutenzione: stanze abbandonate

Le stanze **non si cancellano da sole**. L'app le cancella quando si esce, si inizia una nuova partita
o si smette di condividere, e all'avvio se non c'è più una partita salvata; ma se il telefono si
spegne o si chiude il browser prima, la stanza resta nel database. Ogni tanto apri la console
("Realtime Database" → dati → `rooms`) ed elimina le stanze vecchie a mano.
