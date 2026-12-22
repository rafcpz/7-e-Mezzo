# Il tavolo sul telefono del banco

Stato: approvato dall'utente sulle bozze il 22 dicembre 2026. Aveva scelto B (inclinato); vista la B nell'app
ha preferito la A, in rilievo e vista dall'alto. La B è nella storia del ramo (commit `b99ca88`).

## Perché

Il telefono del banco fa da "staff": chi lo tiene controlla la partita. Deve sembrare un tavolo con i giocatori
seduti intorno, non un tastierino. Quando la puntata arriva dal telefono di chi gioca, cambiarla deve essere un
gesto voluto, e chi l'ha proposta deve saperlo.

## Obiettivi

1. **Tavolo visto dall'alto, in rilievo,** con il piatto al centro e i giocatori intorno, a posti fissi nell'ordine di gioco.
   Si tocca un posto per scegliere chi gioca: la riga «Chi gioca» sparisce.
2. **🃏 al posto della corona**, ovunque si indica il banco.
3. **Con una proposta compilata** il tastierino lascia il posto a «<Nome> propone X» e al tasto «Modifica».
   Senza proposta il tastierino resta com'è oggi.
4. **«Modifica»** riapre il tastierino, con «Fatto · avvisa <Nome>» e «Lascia com'era». Finché è aperto la mano
   non si gioca e una proposta nuova non scrive nel campo.
5. **Il telefono di chi aveva proposto** legge «Il banco ha cambiato la tua puntata: X.».

## Non obiettivi

- Nessun cambio alle regole di gioco (`gameStore.ts`, `gameState.ts`), ai dati salvati, alle regole Firebase.
- La pagina di chi partecipa resta com'è, salvo il 🃏 e l'avviso.
- Nessuna libreria 3D.

## Approcci considerati

- **A, in rilievo (scelto):** tavolo visto dall'alto con spessore e ombre. Nomi grandi, monete quasi invariate.
- **B, inclinato (provato e scartato):** come da seduto al tavolo. Fa più scena; i posti in fondo sono più
  piccoli e le monete vanno disegnate in prospettiva.

## Come

- Il rilievo è disegnato (bordo e fianco del tavolo, fianco del piatto e delle monete, ombre). Nessuna
  trasformazione CSS sugli antenati del piatto: la tela delle monete e il totale del piatto devono restare sopra
  (regola di `CoinPlate`).
- La fisica delle monete non cambia. I voli partono dai posti e ci tornano.
- Posti e piatto si calcolano con una funzione pura dalle misure del riquadro: nessuna sovrapposizione da 2 a 12
  giocatori; sugli schermi bassi i posti diventano compatti.
- L'avviso viaggia nell'istantanea già pubblicata (campo facoltativo `betChange`): le regole Firebase non
  cambiano e le pagine vecchie lo ignorano.

## Scelte della sessione (da controllare)

- I posti girano **in senso orario** a partire dall'alto a sinistra.
- L'avviso parte solo passando da «Modifica». Se il banco scrive un importo suo prima che la proposta arrivi,
  il tastierino resta aperto e la proposta si offre con «Usa», come oggi.
- Mentre si modifica, «Vince il banco» e «Vince <Nome>» sono spenti: così il cambio viene sempre annunciato.
