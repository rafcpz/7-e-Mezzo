# Idee da riprendere

Cose discusse e non ancora decise. Quando se ne sceglie una, diventa un documento in `docs/superpowers/specs`.

## Monete nella stessa posizione su tutti i telefoni

*30 dicembre 2026. In attesa: prima si prova una partita vera con i soli tagli uguali.*

**Oggi.** L'istantanea dice quali monete e banconote ci sono nel piatto (`coins`), non dove sono: la fisica la fa ogni
telefono per conto suo, con numeri casuali suoi. Conti e tagli sono uguali per tutti, le posizioni no.

**Come.** Simulazione deterministica più correzione finale:

1. Il telefono al centro simula il lancio in anticipo, senza disegnarlo, e manda con la mossa le posizioni di partenza, il
   seme dei numeri casuali e le posizioni finali.
2. Ogni telefono, anche quello al centro, rifà lo stesso lancio con lo stesso seme, a passo di tempo fisso e da un punto di
   partenza uguale per tutti. Oggi il passo segue lo schermo e la partenza segue il posto del giocatore sullo schermo.
3. Alla fine ognuno corregge le piccole differenze (`sin`, `cos` ed `exp` possono arrotondare in modo diverso da un browser
   all'altro). Chi entra dopo, o torna sulla pagina, usa subito le posizioni finali.

**Misure**, fatte con Node e non su un telefono: con 39 monete il calcolo in anticipo prende in media 11 ms (30 al massimo) e
le posizioni finali pesano circa 760 byte. Con lo stesso seme ma una partenza diversa le monete finiscono in media a mezzo
diametro di distanza; con un passo di tempo diverso, a un decimo.

**A cosa stare attenti.**

- Monete che sembrano tirate da una calamita: è il motivo per rifare il lancio invece di accompagnarle al posto giusto. Si
  giudica a occhio, su due telefoni veri.
- Devono coincidere anche ordine nella pila, rotazione e faccia, che il disegno WebGPU usa per appoggiare le monete.
- Mosse ravvicinate e «Annulla»: le posizioni in arrivo possono riguardare un piatto già cambiato.
- Le regole non devono mai leggere le posizioni.

**Da non fare:** mandare le posizioni di continuo mentre le monete cadono. Sono troppe scritture per una cosa decorativa.

## Un server centrale

*30 dicembre 2026. Da valutare dentro un progetto più ampio, non per il solo piatto.*

**Oggi.** Decide il telefono al centro, che ha le regole, il mazzo e lo stato della partita; Firebase fa solo da tramite.

**Cosa darebbe.**

- La partita va avanti anche se il telefono al centro si spegne o si scollega.
- Nessun telefono ha il mazzo: oggi chi sa modificare l'app sul telefono al centro può leggerlo.
- Si potrebbe giocare a distanza, senza un telefono al centro del tavolo.

**Cosa costa.** Un servizio da mantenere, forse da pagare, e più dati fuori dai telefoni. Vanno tenuti il gioco da solo e
quello senza rete, che oggi funzionano senza server.

**Per il piatto non basta da solo:** anche un server dovrebbe mandare seme e posizioni, e ogni telefono rifarebbe il lancio.
Il lavoro qui sopra resterebbe valido: cambierebbe solo chi fa la simulazione.

**Da dove partire.** `gameStore.ts` e le regole in `carte/` non dipendono da React: sono la parte che potrebbe girare su un
server.
