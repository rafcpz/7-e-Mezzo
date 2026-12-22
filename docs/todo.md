# Idee per il futuro

Funzionalità discusse e rimandate (dicembre 2026).

Nessuna idea in sospeso.

## Prima di pubblicare

- **Prova su iPhone e Android veri** (l'anteprima nel browser non può simularli): suono delle monete e delle
  banconote all'inizio e dopo blocco schermo o chiamata, vibrazione (aptica), schermo sempre acceso (wake lock),
  avviso delle animazioni ridotte con il menu aperto, piatto pieno con il totale leggibile sul bordo senza coprire
  monete e banconote, scroll della pagina su schermo basso con le monete che restano nel piatto, layout in
  orizzontale, pannello "Chi entra, chi esce?" e sezione "Impostazioni della partita".
- **Suono "tocca a te" sul telefono di chi punta,** su iPhone e Android: serve un tocco sulla pagina dopo averla
  aperta o ricaricata, e con l'interruttore silenzioso dell'iPhone può restare muto.
- **Puntata proposta, con due o tre telefoni veri e il Firebase vero** (i test usano solo il canale finto e
  l'emulatore): proporre da iPhone (Safari) e Android (Chrome) e vedere l'avviso e la vibrazione sul telefono del
  banco; "Tocca a te" e "Proponi" raggiungibili senza fatica su uno schermo basso, anche con la tastiera di
  "Altro" aperta; il conteggio dei telefoni che cala a schermo bloccato, pagina chiusa o rete persa e risale al
  ritorno; il banco che perde la rete e la ritrova mentre qualcuno propone.

## Condivisione (Firebase) da tenere d'occhio

- **Stanze abbandonate:** quelle non chiuse con "Esci" o "Smetti di condividere" restano nel database, insieme
  alle proposte (`proposals/<codice>`; le presenze in `viewers` spariscono da sole quando il telefono si
  scollega). Oggi si cancellano a mano da Realtime Database (`rooms`, `proposals`, `viewers`); decidere se serve
  una pulizia o una scadenza automatica.
- **Limiti del piano gratuito (Spark):** non ancora verificati (connessioni contemporanee, dati scaricati); ora
  si collegano e accedono anche i telefoni che guardano. Controllarli nella documentazione di Firebase e
  impostare un avviso di quota.
- **Limiti dell'accesso anonimo:**
  - chi ha il link può riempire la stanza di voci, una per ogni account anonimo che si crea (proposte e presenze):
    le regole limitano la grandezza di ogni voce, non il loro numero, e il conteggio dei telefoni si può gonfiare;
  - chi ha il link può scegliere il nome di un altro in "Chi sei?" e proporre al suo posto: il banco vede
    "Anna propone…" e decide lui;
  - gli account anonimi si accumulano in Authentication → "Utenti";
  - se serve proteggersi di più: App Check.
- **Due schede dello stesso telefono** (Firebase) condividono lo stesso utente anonimo: contano una volta sola, e
  chiudendone una il telefono sparisce dal conteggio finché l'altra non torna in primo piano.
- **"Il banco ha ricevuto la tua proposta di …"** resta sul telefono di chi ha proposto finché dura il turno, anche se poi
  il banco cambia o azzera l'importo.
