# Fine della partita, statistiche per tutti e suono a chi dà le carte

Data: 2026-12-24. Decisioni prese in chat con chi usa l'app.

## Perché

La partita finisce quando ognuno ha fatto i suoi giri da mazziere, ma l'app non lo sapeva: «Giri per mazziere»
suggeriva solo quando passare il mazzo. E a chi doveva dare le carte non suonava niente.

## Fine della partita

- Di base chi viene sbancato ha finito il suo turno: la partita finisce quando **tutti hanno tenuto il banco una volta**.
- Nelle regole si sceglie **«La partita finisce quando»**: «tutti hanno tenuto il banco» (di base) o «tutti hanno fatto
  almeno 3 giri» (`recoverGiri`). Nel secondo caso chi viene sbancato riprende il banco più avanti, finché tutti hanno fatto almeno
  N giri interi, sommati anche se il banco torna più volte. Un giro è intero quando tutti hanno giocato, anche se
  l'ultimo sbanca. Vale anche per chi chiude il banco prima del tempo.
- «Senza limite»: nessuna fine automatica, e la scelta non si vede.
- Si decide solo tra un banco e l'altro. Chi entra tardi deve fare il suo turno; chi è uscito non conta.
- Al tavolo si apre «Partita finita», con classifica e statistiche, poco dopo l'ultima mano (che si deve vedere).
  «Continua a giocare» la chiude e non viene riproposta; «Chiudi la serata» è quella di sempre.
- Si ricava dallo storico (`matchEnd` in `stats.ts`), niente di nuovo nel salvataggio: «Annulla» la riporta indietro da
  sola. È finita solo se è stato **l'ultimo banco** a completare i turni: così, continuando, non viene richiesta a ogni banco.
- Correzione: «Giri da mazziere» contava anche il giro appena cominciato (3 giri interi risultavano 4). Ora un giro conta
  dalla sua prima mano.

## Statistiche sui telefoni collegati

- Lo snapshot porta sempre `stats` (facoltativo) e, a partita finita, `ended`. Il telefono mostra il riepilogo quando la
  partita è finita e quando la stanza viene chiusa («Chiudi la serata» cancella la stanza: resta l'ultimo snapshot).
- Alternativa scartata: mandare le statistiche solo alla fine. Chiudendo dal menu la stanza sparisce subito, e il
  telefono potrebbe non riceverle.

- Il consenso di «Condividi partita» dice che passano anche le statistiche.

## Suono

Le due note di «Tocca a te», con lo stesso pulsante per spegnerle, anche a chi ha il banco:

- con il mazzo vero, quando il banco passa a te;
- con le carte in app, quando raccolte le imposte devi dare le prime carte, e quando lo sfidante sballa (la mano finisce
  senza che tu abbia toccato niente). Non a ogni mano: di solito la chiude il mazziere, che ha già il telefono in mano.
- Giocando da soli niente di nuovo.
