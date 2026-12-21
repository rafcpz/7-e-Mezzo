# Idee per il futuro

Funzionalità discusse e rimandate (dicembre 2026).

Nessuna idea in sospeso.

## Prima di pubblicare

- **Prova su iPhone e Android veri** (l'anteprima nel browser non può simularli): suono delle monete e delle
  banconote all'inizio e dopo blocco schermo o chiamata, vibrazione (aptica), schermo sempre acceso (wake lock),
  avviso delle animazioni ridotte con il menu aperto, piatto pieno con il totale leggibile sul bordo senza coprire
  monete e banconote, scroll della pagina su schermo basso con le monete che restano nel piatto, layout in
  orizzontale, pannello "Chi entra, chi esce?" e sezione "Impostazioni della partita".

## Condivisione (Firebase) da tenere d'occhio

- **Stanze abbandonate:** quelle non chiuse con "Esci" o "Smetti di condividere" restano nel database. Oggi si
  cancellano a mano da Realtime Database (`rooms`); decidere se serve una pulizia o una scadenza automatica.
- **Limiti del piano gratuito (Spark):** non ancora verificati (connessioni contemporanee, dati scaricati).
  Controllarli nella documentazione di Firebase e impostare un avviso di quota.
