# Salvataggio della partita e "Annulla" — design

## Perché
Lo stato della partita vive solo nella pagina aperta: un ricaricamento o il telefono che chiude
il browser fanno perdere tutto, e un tocco sbagliato ("Vince Sfidante" al posto di "Vince Banco")
non si può correggere.

## Obiettivi
- Salvataggio automatico di ogni mossa sul dispositivo (memoria del browser), senza account né rete.
- Ripresa della partita alla riapertura dell'app.
- "Annulla" di più mosse di fila (scelta dell'utente), anche dopo un ricaricamento.

## Non-obiettivi
- Sincronizzazione tra dispositivi, più partite salvate, storico delle serate passate.
- "Ripeti" (redo).

## Anti-obiettivi
- Perdere una partita in corso per un ricaricamento.
- Saldi che non tornano dopo un annullamento (somma dei saldi + piatto = 0 deve restare vera).
- Cancellare una partita salvata senza conferma.

## Cosa vede l'utente
- **Riapertura con partita salvata:** al posto della schermata di preparazione compare un riquadro
  "Partita in corso" con numero di giocatori, piatto e mazziere, e due pulsanti: "Riprendi" e
  "Nuova partita". "Nuova partita" chiede conferma, poi cancella il salvataggio e mostra la preparazione.
- **Durante la partita:** pulsante "↶ Annulla" in alto accanto a "Esci", disattivato se non c'è nulla
  da annullare. Ogni tocco torna indietro di una mossa (raccolta ante, mano, chiusura banco, sbancato;
  annullare un cambio di mazziere riporta il banco e il piatto di prima). Dopo ogni annullamento,
  per circa 4 secondi, un messaggio "Annullato: <descrizione della mossa> <importo>".
- **Uscita:** confermare "Esci" dal riepilogo chiude la serata e cancella il salvataggio; il testo
  d'avviso lo dice.

## Approcci considerati
1. **Pila di copie dello stato prima di ogni mossa** (scelto). "Annulla" ripristina l'ultima copia.
   Semplice e sicuro: ripristina esattamente piatto, giro, mazziere e storico.
2. Ricostruire lo stato rigiocando lo storico senza l'ultima voce. Più elegante, ma piatto, giro e
   mazziere non dipendono solo dallo storico: fragile.

Scelta: approccio 1 (decisione di Claude, approvata dall'utente).

## Vincoli
- La pila tiene al massimo 200 mosse.
- Lo storico (`logs`) viene solo allungato in testa: una copia può quindi salvare lo stato senza
  `logs` più il numero di voci, così il salvataggio resta piccolo (la memoria del browser ha un limite
  di pochi MB).
- Se il salvataggio fallisce (memoria piena, navigazione privata) il gioco continua senza errori.
  Dati salvati illeggibili o di formato sconosciuto vengono ignorati e cancellati.

## Lasciato a chi costruisce
- Chiave di salvataggio, forma dei dati salvati (con numero di versione).
- Testo esatto della descrizione dell'annullamento, partendo dalla voce di storico della mossa.
