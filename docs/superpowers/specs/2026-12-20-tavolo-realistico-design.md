# Tavolo realistico — design

> Stato: approvato dall'utente il 20 dicembre 2026, dopo il controllo del revisore e le sue
> risposte. Piano: `docs/superpowers/plans/2026-12-20-tavolo-realistico.md`.

## Perché
Al tavolo l'app si usa con il telefono in mano per tutta la serata. L'utente vuole che sia bella da
guardare e "vera" (un piatto dove si sentono cadere le monete) ma anche veloce con una mano e
leggera sulla batteria. Il prototipo (`prototipi/`) e la prova grafica (`prototipi/mockup-tavolo.html`)
sono piaciuti: "sono stupende le animazioni e anche la fisica e il suono".

## Obiettivi
- Schermata di gioco ridisegnata sul modello della prova grafica: panno verde, piatto di porcellana
  con due filetti blu, totale del piatto scritto sul piatto, monete euro realistiche.
- Le monete volano dalla scheda del giocatore al piatto quando paga (ante, mano persa) e dal piatto
  alla scheda quando prende (mano vinta, sbancato, chiusura del banco), con fisica (rimbalzi, urti,
  monete che traballano prima di fermarsi) e suono sintetizzato.
- Controlli a portata di pollice in basso: "Chi gioca" a nomi, puntata con monete, due bottoni grandi.
- Importi in formato italiano ovunque: `1,30 €`, saldi `+1,40 €` / `−0,60 €` / `0,00 €`.
- Stato del gioco in uno store Zustand; il piatto ascolta lo store senza far ridisegnare React.
- Impostazioni ricordate sul telefono: suono sì/no, animazioni "come il sistema" / "sempre".
- Schermo sempre acceso mentre la partita è aperta.
- Le altre schermate (preparazione, ripresa, riepilogo) con lo stesso panno e gli stessi caratteri.

## Non-obiettivi
- Giocatori che entrano/escono a partita in corso, statistiche, regole configurabili (`docs/todo.md`).
- Immagini di monete di terzi: le monete sono dipinte dal codice (vedi "Facce delle monete").
  Un'eventuale immagine futura cambierebbe solo `paintCoin` in `coinArt.ts`.

## Anti-obiettivi (sarebbe un fallimento anche se "funziona")
- Monete nel piatto che non corrispondono al totale del piatto (fino a 40 monete, vedi "Piatto
  molto grande").
- Regole, saldi o storico che dipendono in qualche modo dalle monete disegnate.
- Animazione che gira a vuoto a piatto fermo (batteria): il ciclo deve dormire quando tutto è fermo.
- Mosse bloccate in attesa delle animazioni: il gioco non aspetta le monete.
- Annulla o ripresa di una partita che fanno volare monete a caso.
- Perdere comodità di oggi: bottoni "Ante", "Piatto − ante" e "Tutto", importo libero, storico,
  Annulla.

## Vincoli (dal progetto, vedi CLAUDE.md)
- Regola della casa: tutti pagano l'ante, mazziere compreso.
- Soldi: `toCurrency`, `isApproximatelyZero`, `validateAmount`; saldi sempre derivati dallo storico
  (`computeBalances`); invarianti: somma saldi + piatto = 0, ogni euro contato una volta.
- Ogni mossa registra lo stato per Annulla una volta, dopo i controlli e prima di cambiare lo stato.
- Salvataggio in `localStorage` (`storage.ts`, chiave `7-e-mezzo:partita`, validazione stretta).
- Sito statico sotto `/7-e-Mezzo/`, niente segreti, niente immagini o file di terzi con licenza.
- Il controllo del giro (una mano per giocatore per giro) resta com'è.

## Approcci (scelto dall'utente: 1)
1. **Store Zustand con le mosse come azioni** (raccogli, mano, chiudi banco, annulla, carica, esci).
   Il piatto si iscrive allo store: per ogni nuova voce dello storico usa le `movements` per sapere
   da chi partono o a chi vanno le monete; se lo storico si accorcia (Annulla) o viene caricato
   (ripresa) si allinea al totale senza animazione. Regole e animazione restano separate.
2. Stato com'è oggi (`useState` in `ActiveGame`) e chiamate al piatto dentro ogni mossa:
   meno codice, ma regole e animazione intrecciate e Annulla da gestire caso per caso.
3. Piatto che guarda solo il totale: semplicissimo, perde il volo da/verso il giocatore.

## Decisioni prese con l'utente
- Approccio 1, Zustand (libreria ~1 KB). matter-js e motion **non** si usano: fisica propria
  (`prototipi/coinPhysics.ts`, testata) e disegno su canvas fuori da React. Motivi misurati sul
  test dell'utente: React ridisegnava le monete a ogni fotogramma anche a piatto fermo (~565
  modifiche al secondo), matter-js non gestisce caduta/rimbalzo/traballare, peso +86 KB compressi.
- Panno: **"panno da biliardo"** della prova grafica (`prototipi/mockup-tavolo.html`, classe
  `panno-biliardo`): grana fine disegnata a 3× (tessera 768 px mostrata a 256 px, rilievo con
  `feConvolveMatrix edgeMode="wrap"` così le tessere combaciano), macchie larghe come unica immagine
  `cover` non ripetuta (ripetute mostravano giunture: "effetto quadretti"), luce di lampada e vignetta.
- Animazioni: di base seguono il sistema (riduci movimento); opzione per forzarle e avviso quando
  il sistema le riduce (l'utente aveva "Effetti animazione" spento su Windows e non vedeva niente).
- Caratteri: Bodoni Moda (nomi, importi grandi) e Figtree (testo dell'interfaccia).
- Facce delle monete (approvato dall'utente, dopo il confronto con il componente SVG `EuroCoin`
  proposto dall'utente): restano dipinte su canvas da `coinArt.ts`, ma prendono dalle SVG
  dell'utente l'impaginazione della faccia comune (cifra grande **scura** a sinistra, tre linee
  verticali e la scritta a destra, 12 stelle sul bordo) perché si leggono molto meglio delle cifre
  in rilievo chiaro attuali. Da correggere rispetto alle SVG: la cifra a due caratteri copriva la
  "C" di CENT ("50ENT"); la luce non va disegnata nella faccia (gradiente diagonale, ellisse di
  riflesso) perché ruoterebbe con la moneta: la dà il livello di luce fisso (`paintRig`).
  Da correggere nelle nostre: il bordo in rilievo è troppo chiaro e fa sembrare argentate anche
  le monete d'oro e di rame; deve restare del colore del metallo.
  Il componente dell'utente è conservato come riferimento in
  `2026-12-20-tavolo-realistico-eurocoin.md`, accanto a questo documento.
- Formato italiano degli importi.
- Monete della puntata che **si sommano**; un tocco sull'importo lo azzera. (Nella prova grafica
  il tocco sostituiva la puntata: vale questa decisione.)
- Bottone "Ante" tenuto, accanto a "Piatto − ante" e "Tutto".
- Piatto disegnato con al massimo 40 monete (vedi "Piatto molto grande"): l'importante è che
  logica e funzioni restino giuste a qualsiasi cifra.
- Schermata pensata per il telefono in verticale; su tablet e computer una colonna larga come un
  telefono al centro del panno, con lo storico nel pannello del menu come sul telefono.
- Uscita in due tappe, perché ogni invio su `main` va subito online e l'app si usa nelle serate
  (vedi "Tappe").
- A fine lavoro si tolgono `prototipi/`, i file di prova dell'utente nella radice
  (`CoinPlateTest.tsx`, `test-piatto.html`, `test-piatto.tsx`, mai salvati in git) e le
  dipendenze matter-js, motion e @types/matter-js aggiunte in `package.json`/`package-lock.json`
  e mai salvate.

## Design

### Stato: store Zustand
- Un file store (es. `gameStore.ts`) con `GameState`, la cronologia per Annulla e le azioni.
  Le regole oggi dentro `ActiveGame.tsx` (`startRound`, `handleTransaction`, `performDealerSwitch`,
  `updateRoundProgress`, `closeBank`, `handleUndo`) diventano azioni dello store, con le stesse
  funzioni pure di `gameState.ts` e `balances.ts`. Ogni azione registra la cronologia una volta,
  dopo i controlli.
- Salvataggio automatico: iscrizione allo store che chiama `saveGame` (resta `storage.ts` con la sua
  validazione; non il middleware `persist`).
- Lo stato solo di interfaccia (sfidante selezionato, puntata in digitazione, avvisi, finestre)
  resta nei componenti, salvo dove serve altrove: scelta del builder.
- Test delle azioni dello store (vitest, ambiente node): ante, mano vinta/persa, sbancato,
  chiusura del banco, giro, annulla, invariante saldi + piatto = 0.

### Piatto e monete
- Spostare `coinPhysics.ts`, `coinArt.ts`, `coinSound.ts`, `CoinPlate.tsx` da `prototipi/` a una
  cartella dell'app (aggiungerla ai `content` di Tailwind) con i loro test.
- Regola unica per le animazioni, funzione pura testata: per ogni nuova voce di storico, in ordine
  cronologico, ogni movimento negativo (il giocatore paga) lancia quell'importo dalla scheda del
  giocatore nel piatto; ogni movimento positivo (il giocatore prende) toglie quell'importo dal piatto
  verso la scheda. Copre ante, mano, sbancato (la voce "vince la mano" porta il movimento) e
  chiusura del banco.
- Le schede dei giocatori registrano il loro elemento per id (punto di partenza/arrivo).
- Le animazioni non bloccano il gioco: se arrivano mosse mentre le monete volano, si accodano; con
  Annulla o caricamento si svuota la coda e si allinea (`sync`) al totale del piatto. A fine coda il
  piatto deve contenere esattamente il totale (controllo di sicurezza con `sync`).

### Piatto molto grande
- Il piatto disegna al massimo 40 monete (`toCoins(cents, max = 40)`, il limite di oggi: circa
  80 € in monete da 2 €). Oltre, le monete disegnate restano al massimo e il totale scritto è
  l'unica cifra che conta.
- Le monete sono solo una vista: regole, saldi, storico, salvataggio e Annulla non leggono mai il
  piatto disegnato. Con un piatto oltre il limite il gioco funziona esattamente come sotto.
- Le animazioni non devono rompersi oltre il limite: se si deve togliere più di quanto è disegnato,
  volano verso il giocatore le monete che ci sono e poi il piatto si allinea al nuovo totale
  (sempre limitato a 40 monete). Il controllo di fine coda confronta il piatto con il totale
  limitato, non con il totale vero. Test della regola con un piatto sopra il limite.

### Schermata di gioco (dall'alto)
- Barra: Esci, "Giro 2, ante 0,20 €", altoparlante, menu (Storico, Animazioni), Annulla.
- Piatto con il totale; "Banco: Marco".
- Striscia dei giocatori: nome, saldo colorato, ✓ di chi ha giocato nel giro, bordo oro al banco;
  scorre in orizzontale e porta in vista la scheda verso cui volano le monete.
- In basso, a inizio giro: il bottone grande "Raccogli le puntate (1,20 €)", come nella prova
  grafica (scelta di Claude: la bozza non lo nominava, ma è la mossa che apre ogni giro).
- In basso, a giro aperto: "Chi gioca" (nomi; chi ha già giocato disabilitato con ✓); "Puntata"
  con l'importo grande; monete 20c, 50c, 1 €, 2 € che **si sommano** alla puntata (toccare
  l'importo la azzera); "Ante", "Piatto − ante" e "Tutto" che impostano la puntata a quella cifra
  (Tutto disabilitato al primo giro, come oggi); "Altro" per scrivere un importo; "Vince il banco"
  / "Vince <nome>"; "Chiudi banco e passa il mazzo".
- Su schermi larghi: la stessa colonna, larga come un telefono, al centro del panno. Il canvas
  delle monete resta a tutta finestra, così i voli dalla colonna al piatto funzionano uguali.
- Storico: lista attuale in un pannello che si apre dal menu.
- Messaggi di errore e avviso di Annulla come oggi.

### Importi
- Nuovo formato ovunque: `1,30 €`; `formatBalance` → `+1,40 €` / `−0,60 €` / `0,00 €` (test da
  aggiornare). I messaggi già salvati nello storico restano come sono.
- Gli importi scritti accettano la virgola (la tastiera numerica italiana la usa): `validateAmount`
  e la lettura dell'importo normalizzano `0,30` → `0.30`. Campi con `inputMode="decimal"`.

### Impostazioni
- Suono sì/no e animazioni "come il sistema"/"sempre", salvate in `localStorage` (chiave propria).
- Se il sistema riduce le animazioni e l'impostazione è "come il sistema": avviso con
  "Mostra le animazioni comunque".

### Schermo acceso
- `navigator.wakeLock.request('screen')` mentre la schermata di gioco è aperta e visibile;
  richiesto di nuovo al ritorno in primo piano; se il browser non lo supporta, niente.

### Altre schermate
- Preparazione, ripresa, riepilogo d'uscita: panno, schede color porcellana, Bodoni/Figtree,
  importi italiani. Comportamento invariato.

### Tappe
Ogni tappa finisce con test e `npm run build` verdi e va su `main` (quindi online) solo quando è
completa.
1. **Store:** lo store Zustand con le mosse come azioni e i suoi test; la schermata di gioco
   attuale passa a usarlo senza cambiare aspetto né comportamento. In questa tappa si tolgono
   dalle dipendenze matter-js, motion e @types/matter-js e si aggiunge zustand; con loro si
   cancellano già i file di prova dell'utente nella radice, che le importano e altrimenti
   romperebbero `tsc` (scelta di Claude sul momento; la cancellazione era già approvata).
2. **Tavolo:** panno, piatto e monete, nuova schermata di gioco, importi italiani, impostazioni,
   schermo acceso, altre schermate restilizzate, pulizia finale. Esce tutta insieme, così online
   non c'è mai un aspetto a metà.

### Pulizia
- A integrazione finita rimuovere `prototipi/` (e la sua voce in `tailwind.config.js`) e i file di
  prova dell'utente nella radice (`CoinPlateTest.tsx`, `test-piatto.html`, `test-piatto.tsx`).
  Approvato dall'utente: i tre file di prova non sono mai stati salvati in git, quindi una volta
  cancellati non si recuperano. I font Inter/JetBrains lasciano il posto a Bodoni Moda/Figtree.

## Lasciato al builder
- Nomi dei file e struttura della cartella delle monete; forma esatta dello store.
- Come caricare i font (link come oggi o pacchetti locali).
- Dettagli visivi non decisi qui, purché fedeli alla prova grafica.

## Domande aperte per l'utente
Nessuna. Quelle della bozza e del revisore hanno avuto risposta e sono nelle decisioni sopra.
