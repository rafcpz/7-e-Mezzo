# Controllo del giro — design

## Perché
Regola della casa: nel giro di un mazziere ogni giocatore gioca **una sola volta** contro il banco.
L'app tiene già il conto (`playersPlayedThisRound`) ma non impedisce di far rigiocare qualcuno,
e dopo ogni mano propone il prossimo nell'ordine del tavolo anche se ha già giocato.

## Obiettivi
- Nella lista "Sfidante" chi ha già giocato nel giro è visibile ma non selezionabile ("✓ già giocato").
- Dopo ogni mano viene proposto il prossimo giocatore, nell'ordine del tavolo, che non ha ancora giocato.
- Nel riquadro "Giocatori" una ✓ accanto a chi ha già giocato nel giro.
- Quando hanno giocato tutti parte il giro successivo e le ✓ si azzerano (comportamento attuale).
- "Annulla" ripristina anche le ✓ (fanno parte dello stato salvato: nessun lavoro in più).

## Non-obiettivi
- Eccezioni alla regola (l'utente conferma: sempre una volta a giro).

## Approcci
1. **Funzioni pure in `gameState.ts` per "prossimo sfidante" e "avanzamento del giro"** (scelto),
   usate dalla schermata e testate. 2. Logica direttamente nel componente: non testabile.
Scelta di Claude, approvata dall'utente insieme al design.
