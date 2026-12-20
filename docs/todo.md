# Idee per il futuro

Funzionalità discusse e rimandate (dicembre 2026).

- **Giocatori durante la partita:** aggiungere chi arriva a serata iniziata e togliere chi se ne va.
  Da decidere: cosa succede se esce il mazziere o qualcuno con un saldo diverso da zero.
- **Regole della casa configurabili:** per esempio se "Tutto" è vietato al primo giro del mazziere
  (oggi sempre vietato) o l'ante proposto di partenza.

## Manutenzione

- **Aggiornare le dipendenze all'ultima versione su npm**, in un branch apposito creato da `main`
  (situazione di `npm outdated` a dicembre 2026):

  | Pacchetto              | Attuale  | Ultima  |
  | ---------------------- | -------- | ------- |
  | `@types/node`          | 20.19.43 | 26.6.12 |
  | `@vitejs/plugin-react` | 4.7.0    | 6.3.1   |
  | `lucide-react`         | 0.562.0  | 1.94.0  |
  | `tailwindcss`          | 3.4.19   | 4.3.5   |
  | `typescript`           | 5.9.3    | 7.1.2   |
  | `vite`                 | 5.4.21   | 8.4.4   |
  | `vitest`               | 2.1.9    | 5.1.2   |

  Sono tutti salti di versione major: leggere le note di migrazione di ognuno. Tailwind 4 in
  particolare cambia configurazione (`tailwind.config.js`, `postcss.config.js`, i glob `content`).
  Alla fine devono passare `npm test`, `npm run test:e2e` e `npm run build`, e l'app va provata con `npm run dev`.

## Prima di pubblicare

- **Prova su iPhone e Android veri** (l'anteprima nel browser non può simularli): suono delle monete e delle
  banconote all'inizio e dopo blocco schermo o chiamata, vibrazione (aptica), schermo sempre acceso (wake lock),
  avviso delle animazioni ridotte con il menu aperto, piatto pieno con il totale leggibile sul bordo senza coprire
  monete e banconote, scroll della pagina su schermo basso con le monete che restano nel piatto, e layout in
  orizzontale.
