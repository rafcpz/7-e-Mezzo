# Saldi per giocatore e riepilogo finale — design

## Perché
Al tavolo i soldi veri passano di mano subito (chi vince prende dal piatto e mette in tasca).
L'app oggi segue solo il piatto: nessuno sa quanto è in più o in meno nella serata.
Il saldo è quindi un **tabellone**, non un sistema per regolare debiti.

## Obiettivi
- Saldo per giocatore visibile durante la partita.
- Riepilogo finale (classifica) quando si esce dal tavolo.

## Non-obiettivi
- Calcolo "chi deve a chi" (i soldi passano di mano in tempo reale).
- Salvataggio della partita e "Annulla ultima mossa" (passo successivo, ma questo design li prepara).
- Modifica della regola dell'ante: pagano tutti, mazziere compreso (regola della casa).

## Anti-obiettivi
- Saldi che non tornano: somma dei saldi + piatto deve essere sempre 0.

## Regole del saldo
- Ante: −ante a ogni giocatore, mazziere compreso; il piatto cresce di ante × giocatori.
- Sfidante vince la mano: sfidante + puntata (presa dal piatto).
- Sfidante perde la mano: sfidante − puntata (versata nel piatto).
- Chiusura banco: mazziere + piatto residuo.
- Sbancato: sfidante + intero piatto; il mazziere non incassa.

## Cosa vede l'utente
- Nella schermata di gioco, riquadro "Giocatori" in ordine di rotazione: corona sul mazziere,
  nome, saldo con segno (verde se > 0, rosso se < 0, neutro se 0), formato €.
- Premendo "Esci": il modale mostra la classifica finale (ordinata per saldo, decrescente) e,
  se il piatto non è vuoto, la riga "Ancora nel piatto: X €". Poi "Annulla" / "Esci".
  Il testo avverte che i dati andranno persi.

## Approcci considerati
1. **Movimenti registrati nello storico, saldi calcolati dallo storico** (scelto).
   Ogni voce dello storico porta l'elenco dei movimenti per giocatore (id giocatore, importo).
   I saldi sono la somma dei movimenti. Pro: un'unica fonte di verità, base pronta per
   "Annulla" e salvataggio. Contro: un po' più di struttura oggi.
2. Contatore `balance` su ogni giocatore aggiornato a ogni transazione. Più semplice oggi,
   ma l'annullamento richiederebbe di tenere in sincronia contatori e storico.

Scelta: approccio 1 (decisione di Claude, approvata dall'utente insieme al design).

## Lasciato a chi costruisce
- Forma esatta dei tipi (es. `movements?: { playerId: string; amount: number }[]` su `GameLog`).
- Posizione del riquadro nel layout (colonna sinistra sotto il mazziere o sopra lo storico).
- La funzione di calcolo dei saldi va estratta come funzione pura, testabile.
- Arrotondamenti con gli helper esistenti (`toCurrency`, `isApproximatelyZero`).
