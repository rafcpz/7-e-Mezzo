# Giocatori guidati dall'app

Stato: approvato dall'utente (23 dicembre 2026), compresi le carte date da solo dal banco dell'app e l'apertura senza rete.

## Perché

Con le carte dell'app oggi serve un telefono con internet per ogni giocatore. L'utente vuole poter giocare **da solo**, quando
gli altri non ci sono, oppure **riempire il tavolo** insieme ad altri. I giocatori dell'app li fa giocare il telefono che dà
le carte.

## Obiettivi

1. Una partita intera da soli contro l'app, senza condividere e senza internet.
2. Una partita intera a un tavolo misto: persone con il loro telefono e giocatori dell'app.
3. Ogni giocatore dell'app decide solo con ciò che vedrebbe una persona al suo posto.
4. Giocatori diversi tra loro, **senza che nessuno sappia chi è chi** (deciso dall'utente).

## Non obiettivi

- Livelli di difficoltà, statistiche sui caratteri, giocatori che imparano dalle partite.
- Giocatori dell'app con il mazzo vero. Tavoli di soli giocatori dell'app.
- Un giocatore dell'app che prende il posto di una persona a metà mano.
- I mazzi regionali: li segue un'altra sessione.

## Anti-obiettivi

- Un giocatore dell'app che usa il mazzo o una carta coperta altrui.
- Un carattere che si legge da qualche parte: schermo, storico, riepilogo, telefoni degli altri.
- Una mossa automatica fatta due volte, o una partita ferma perché un giocatore dell'app non muove.
- Qualcosa che cambia nelle partite tra sole persone o con il mazzo vero, a parte l'apertura senza rete.

## Caratteri

Sono tre. L'app ne tira a sorte uno per ogni giocatore dell'app, indipendentemente dagli altri: possono essercene due uguali,
così non si indovina per esclusione. Resta lo stesso per tutta la partita, anche dopo una ricarica o se esce e rientra.
**Non si sceglie, non si cambia e non viene mai mostrato**, neppure alla fine o a chi ha aperto la partita (deciso
dall'utente). Il nome non ha nessun legame con il carattere.

| | Si ferma da | Punta |
|---|---|---|
| Prudente | 4 e mezzo | quasi sempre il minimo |
| Equilibrato | 5 | il minimo; circa un quarto del piatto con carte buone |
| Spericolato | 6 | fino a metà piatto, a volte bluffa; «Tutto» con un 7 o la matta, se permesso |

- Carte buone sono 6, 7 e matta: in una simulazione usa e getta (40.000 mani per caso, contro un banco attento) sono le sole
  prime carte con cui lo sfidante vince più di una volta su due. In media il banco vince circa 6 mani su 10, e fermarsi a 4,
  a 5 o a 6 sposta l'esito di circa un punto su cento: si distinguono da quanto puntano, non da quanto sono forti.
- Ogni tanto si scostano dalla loro abitudine (mezzo punto prima o dopo, una puntata diversa): il carattere si può intuire
  giocando, ma una mano sola non lo rivela.
- Le puntate sono multipli di 5 centesimi, almeno il minimo e mai sopra il piatto. Se «Tutto» è vietato non puntano tutto il
  piatto, salvo quando il minimo coincide con il piatto.

## Banco

- Guarda le carte scoperte dello sfidante e la propria mano, e chiede carta solo se così ha più probabilità di vincere. Vale
  per tutti e tre; il carattere pesa solo quando le due scelte quasi si equivalgono.
- Non ricorda le carte delle mani passate e non tiene conto di quanto ha puntato lo sfidante.
- A giri finiti chiude il banco da solo. Con «Senza limite» lo chiude dopo 2, 3 o 4 giri, secondo il carattere.
- Mentre il banco è suo, «Chiudi banco» non compare: decide lui.
- «Raccogli le puntate» resta sempre un tocco sul telefono al centro. Tra un banco e l'altro c'è quindi una pausa, in cui
  cambiare giocatori o annullare.

## Chi dà le carte, e le pause

- Se il banco è una persona, le carte partono solo con il suo tocco, come oggi.
- **Se il banco è dell'app, le dà da solo circa 4 secondi dopo l'esito.** Il tasto «Dai tu le carte» le anticipa. *Cambia una
  decisione precedente, «le carte non partono mai da sole» (confermato dall'utente).*
- «Carta» e «Sto»: 1–2 secondi, un po' a caso. Puntata: 1,5–3 secondi. La pausa non dipende dalla carta, per non tradirla.
- Con la pagina in secondo piano i giocatori dell'app aspettano; al ritorno ripartono.
- Dopo «Annulla» il banco dell'app aspetta un tocco, così si può annullare più volte.

## Al tavolo

- Nella preparazione, con «Con le carte dell'app», c'è «Aggiungi un giocatore dell'app». Riceve un nome italiano libero (Gino,
  Pina…), che si può cambiare, e si sposta e si toglie come gli altri.
- Accanto al nome c'è un piccolo robot, uguale per tutti, su ogni telefono; si legge «giocatore dell'app».
- Non compare in «Io sono…» e «Chi sei?». Nessuno lo aspetta e non si può saltare.
- Entra ed esce da «Chi entra, chi esce?». Saldi, storico, statistiche e riepilogo lo trattano come gli altri.
- Al tavolo resta sempre almeno una persona: senza, la partita non parte e l'ultima non può uscire.
- Se si passa a «Con il nostro mazzo», i giocatori dell'app spariscono dalla lista e tornano se si torna indietro.

## Da soli

- «Con le carte dell'app» si offre sempre, con la nota «Un telefono a testa, o da soli contro l'app».
- Con una sola persona il pannello di condivisione non si apre e il telefono sa già chi è («Io sono»). Si può comunque
  condividere dal menu, per farsi guardare.
- La propria carta è scoperta, con la somma, invece di «Tieni premuto»: non c'è nessuno a cui nasconderla.
- Se entra una seconda persona, tutto torna come oggi: si condivide e la carta si guarda tenendo premuto.

## Senza internet

*Riguarda tutta l'app (confermato dall'utente).*

- Dopo una prima visita con la rete, l'app si apre anche senza, con il mazzo vero e con le carte dell'app.
- Con la rete si carica sempre la versione pubblicata: la copia sul telefono serve solo se la rete manca o non risponde entro
  pochi secondi. Una pagina e i suoi file sono sempre della stessa versione.
- Condividere e guardare una partita continuano a richiedere internet.
- Limite: il telefono può cancellare la copia se l'app non si usa per molto tempo; basta riaprirla con la rete.

## Approcci considerati

**Come decidono**
- **A. Ricevono la stessa vista dei telefoni (proposto).** Tavolo pubblico (`TableView`) più la propria carta. La funzione che
  decide non riceve il mazzo né la mano intera, quindi non può barare; i test lo confermano.
- B. Leggono la partita intera e promettono di non guardare: più corto, ma un errore non si noterebbe.

**Chi li muove, e come si gioca da soli**
- **A. Un pilota sul telefono al centro, accanto alla rete (proposto).** Passa dalle stesse azioni di `gameStore` e controlla il
  passo (`step`) prima di ogni mossa. Da soli la rete non si avvia; a un tavolo misto lavora insieme a `CardDesk`.
- B. Finti telefoni collegati a un canale finto: riusa di più, ma da soli richiederebbe una stanza inutile.
- C. Dentro `gameStore`: mescolerebbe pause e scelte alle regole dei soldi.

**Senza internet**
- **A. Un piccolo service worker scritto a mano (proposto),** con l'elenco dei file creato alla compilazione.
- B. Una libreria (PWA/Workbox): più completa, ma una dipendenza in più per poche righe.
- C. Niente apertura senza rete: si gioca solo se la pagina era già aperta. Non basta per l'obiettivo 1.

## Come è fatto

- **Dati.** Chi è dell'app è pubblico: `Player.bot`, anche nell'istantanea come campo facoltativo. Il carattere sta in un campo
  a parte di `SavedGame`, **mai** in `GameState`, istantanea o storico. Se manca o è rovinato si tira di nuovo a sorte. La
  versione del salvataggio resta 1.
- **Decisioni** in `carte/`: funzioni pure, con il caso iniettabile.
- **Pilota:** una mossa alla volta. Se il passo è cambiato mentre aspettava, la mossa decade. Una ricarica a metà mano riprende
  da dov'era.
- **Rete.** Un giocatore dell'app conta come presente. La sua carta non viene mai spedita e le mosse di un telefono al suo
  posto sono ignorate. Regole e canale Firebase non cambiano.
- **Limite dichiarato:** chi possiede il telefono al centro può leggere caratteri e carte dagli strumenti del browser, come già
  oggi il mazzo.

## Verifiche

- **Decisioni:** i tre caratteri, i limiti delle puntate, «Tutto» vietato, il banco. Cambiando il mazzo e le coperte altrui, a
  parità di vista, la scelta è identica.
- **Segreti:** in una partita intera né carte coperte né caratteri compaiono in istantanea, storico, pagina o testi letti dai
  lettori di schermo.
- **Partite intere simulate:** saldi più piatto sempre zero, nessun blocco, con e senza limite di giri, con uno sbancato.
- **Pilota:** ricarica, secondo piano, «Annulla», «Annulla questa mano», mosse in ritardo o doppie.
- **Browser:** partita da soli senza rete, sulla versione compilata, riaprendo la pagina offline; tavolo misto con altri
  telefoni; giocatori dell'app che entrano ed escono. I test di oggi restano verdi, salvo i testi cambiati qui.
- **Telefoni veri,** da aggiungere a `docs/todo.md`: ritmo delle pause, apertura senza rete su iPhone e Android, tavolo misto con
  il Firebase vero.

## Lasciato a chi costruisce

Divisione dei file, elenco dei nomi, disegno del robot, frequenza degli scostamenti e dei bluff, durata esatta delle pause. A fine
lavoro si aggiornano `CLAUDE.md`, `AGENTS.md` se serve e `docs/todo.md`. Nei file comuni con i mazzi regionali le modifiche
restano al minimo.
