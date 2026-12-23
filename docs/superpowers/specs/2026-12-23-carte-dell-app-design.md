# Giocare con le carte dell'app

Stato: approvato dall'utente (23 dicembre 2026). Regole, strada, skin e posizione delle carte sono già scelte con l'utente sulle
bozze (`2026-12-23-carte-bozze/`: `skin-carte.html`, `schermate.html`). Le bozze
sono il riferimento per l'aspetto; il loro codice si riscrive.

## Perché

L'app tiene i conti mentre si gioca con un mazzo vero. L'utente vuole poter giocare **anche quando il mazzo non c'è**,
seduti insieme oppure a distanza. In quei casi tutti hanno un telefono con internet.

## Obiettivi

1. Alla preparazione si sceglie **«Con il nostro mazzo»** (l'app di oggi, identica) o **«Con le carte dell'app»**.
2. Con le carte dell'app: mazzo napoletano da 40, carta coperta che vede solo chi la riceve, «Carta» e «Sto» dal proprio
   telefono, esito deciso dall'app con le regole della casa.
3. I soldi restano quelli di oggi: imposta, piatto, giri, sbancato, saldi, storico, statistiche.
4. Chi è lontano vede sul suo telefono tutto ciò che serve per giocare.
5. Il disegno delle carte è una **skin** sostituibile: l'utente in futuro vuole personalizzarla.

## Non obiettivi

- Voce, video, chat: a distanza si usa una chiamata a parte.
- Un server che fa da mazziere; protezione da chi manomette l'app sul telefono che apre la partita.
- Giocare con un telefono solo che gira, o senza internet. Giocatori automatici.
- Carte disegnate in WebGPU o sopra il piatto. Scelta tra più skin e caricamento di immagini proprie: solo predisposti.
- Copiare i disegni di un mazzo in commercio (Modiano compresa): l'app è pubblica. L'iconografia tradizionale sì.

## Anti-obiettivi (sarebbe un fallimento anche se "funziona")

- Una carta coperta che arriva a un telefono che non deve vederla, o che compare sullo schermo al centro.
- Con il nostro mazzo cambia qualcosa: schermate, rete, peso del pacchetto, partite salvate.
- Una mano pagata due volte o persa per un doppio tocco, una ricarica o una rete che cade.
- Una partita bloccata senza via d'uscita perché un telefono è sparito.

## Regole delle carte

Decise dall'utente, salvo dove è scritto *(scelta della sessione)*.

- Asso–7 valgono il loro numero, fante, cavallo e re mezzo punto. Si conta in **mezzi punti interi**, mai con decimali.
- Sfidante e banco ricevono **una carta coperta a testa, nuove a ogni sfida**. Ognuno vede subito la propria.
- Lo sfidante punta **dopo** aver visto la carta. Limiti di oggi: minimo `minimumBet`, massimo il piatto, «Tutto» secondo
  `isAllInAllowed`. La puntata vale subito, il banco non la conferma *(scelta della sessione)*.
- Poi chiede carte, sempre scoperte, o sta. Oltre 7 e mezzo **sballa**: mostra la coperta e perde. Il banco non
  gioca, ma scopre anche lui la sua carta.
- Chi fa **7 e mezzo si ferma da solo e mostra subito le carte**. Vale per lo sfidante e per il banco.
- Se lo sfidante sta, la sua coperta resta coperta fino all'esito. Il banco scopre la sua e gioca, libero di fermarsi
  quando vuole. Se sballa, vince lo sfidante.
- **A pari punti vince il banco**, anche 7 e mezzo contro 7 e mezzo. Il 7 e mezzo paga quanto la puntata, anche con due
  carte, e non fa passare il banco.
- **Matta: il sette di denari (settebello).** Vale da mezzo punto a 7, sempre il valore migliore per chi ce l'ha,
  scelto dall'app: il totale più alto che non supera 7 e mezzo. Da sola 7; con una figura 7 e mezzo; con un 3 fa 7;
  con un 7 fa 7 e mezzo; con 4 e ½ fa 7 e mezzo. Se neppure con mezzo punto si resta entro 7 e mezzo, si sballa.
- **Si rimescola** tutto il mazzo quando passa il banco (chiuso o sbancato) e prima di una mano se restano 2 carte o
  meno; a metà mano, se il mazzo è finito, si rimescolano gli scarti, mai le carte sul tavolo.
- Il banco passa solo quando il piatto finisce o con «Chiudi banco». A giri finiti l'app **consiglia** e basta.

## Approcci considerati

- **A. Il telefono che apre la partita fa da mazziere (scelto).** Mescola, manda a ciascuno la sua carta in uno spazio
  privato, pubblica le carte scoperte e riceve le richieste. Prolunga la condivisione di oggi, senza costi nuovi. Limiti
  accettati: se quel telefono si spegne la partita aspetta, e chi lo possiede potrebbe leggere le carte manomettendo l'app.
- **B. Un server fa da mazziere.** Nessuno può sbirciare, ma serve un piano a consumo e regole, soldi e annulla
  andrebbero portati sul server.
- **C. Tutte le carte a tutti, coperte solo nel disegno.** La più semplice, ma chiunque abbia il link può leggerle.

Carte sul telefono al centro: **sotto il tavolo** (scelto), al posto dei tasti. Sul tavolo erano più vere, ma piccole,
sopra le monete e da disegnare in WebGPU.

## Come si svolge

**Preparazione.** Prima scelta della schermata: «Con il nostro mazzo» / «Con le carte dell'app», riproposta la volta dopo
(`lastGame`). La seconda si offre solo se la condivisione è disponibile (`syncAvailable`), e dice «Serve un telefono con
internet per ogni giocatore». Non si cambia a partita iniziata.

**Collegarsi.** Iniziata la partita si apre il pannello di condivisione con l'avviso di oggi, più una frase: anche le
carte passano da Google Firebase. Senza consenso non si può giocare con le carte: si resta sul pannello o si esce.
Ognuno sceglie chi è con «Chi sei?»; il telefono al centro usa «Io sono…» se è di un giocatore.

**Una mano.**

| Fase | Che cosa succede | Chi agisce |
|---|---|---|
| Distribuzione | «Dai le carte ad Anna»; se manca un telefono, «Aspettiamo Anna» | banco o telefono al centro |
| Puntata | due carte coperte distribuite | sfidante |
| Sfidante | «Carta» / «Sto» | sfidante |
| Banco | scopre, «Carta» / «Sto» | banco |
| Esito | carte scoperte, soldi mossi, «Vinci tu: +0,40 €» | come Distribuzione, per la mano dopo |

- «Raccogli le puntate» resta sul telefono al centro. Poi l'app propone il primo sfidante; dopo ogni mano propone il
  successivo in ordine di posto (`nextChallengerId`).
- **Le carte non partono mai da sole** (deciso dall'utente): le dà un tocco su «Dai le carte ad Anna», che c'è sul telefono
  di chi ha il banco e su quello al centro. L'esito resta sullo schermo fino a quel tocco.
- Cambiare sfidante (toccando il posto), «Chiudi banco», «Salta» e «Annulla» si fanno **solo prima di dare le carte**, dal
  telefono al centro. Date le carte, la mano si gioca: così nessuno guarda la sua carta e poi si tira indietro.
- **A giri finiti l'app consiglia e basta:** sul telefono al centro «Chiudi banco e passa il mazzo» diventa il tasto
  principale e «Dai le carte» resta accanto; sul telefono del banco si legge «3° giro finito».
- Il cambio dei giocatori resta tra un banco e l'altro, come oggi.

**Annulla.** Annulla l'ultima mossa sui soldi, come oggi, ed è spento a mano in corso. Le carte non tornano mai nel mazzo:
la mano annullata si rigioca con carte nuove.

**Se un telefono sparisce.** Il gioco aspetta: «Anna non è collegata». Quando torna, ritrova la sua carta e riprende da
dov'era. Se non torna, dal telefono al centro:

- a mano in corso, **«Annulla questa mano»**, con conferma: nessun soldo si muove, le carte vanno negli scarti e si torna a
  «Dai le carte». Tutti leggono che la mano è stata annullata. Non passa da «Annulla»;
- prima di dare le carte, **«Salta Anna per questo giro»** (deciso dall'utente), solo se il suo telefono non è collegato:
  non paga e non prende, l'imposta resta nel piatto, risulta aver giocato e al giro dopo tocca di nuovo a lei. Lo
  storico lo segna e «Annulla» lo annulla;
- se manca chi ha il banco, «Chiudi banco».

**Se si smette di condividere** a partita in corso, la mano si ferma e il telefono al centro propone di condividere di nuovo:
il link è nuovo, la mano riprende da dov'era.

**Se cade o si ricarica il telefono al centro,** gli altri leggono «Il telefono al centro non è collegato» e i tasti sono
spenti. Oggi non se ne accorgono: serve la presenza descritta in «Come è fatto». Alla ripresa la mano continua identica: stesso mazzo, stesse carte.

## Schermate

**Telefono di chi gioca** (`WatchView`, solo con le carte dell'app). In alto nome e saldo, piatto e puntata. Poi le carte
del banco e «Le tue carte», con la somma accanto. In basso i tasti della fase: `BetPad` e «Punta 0,40 €»; «Carta» e
«Sto»; l'esito. Tutto sta in 375×667 senza scorrere nelle fasi in cui si decide. Con più di tre carte si sovrappongono,
lasciando visibile l'angolo con il valore. Saldi del tavolo e ultime mani restano sotto.

- La propria coperta è visibile per tutta la mano, con «La vedi solo tu».
- Chi ha il banco ha la stessa schermata, a parti invertite: vede la sua coperta, le carte scoperte dello sfidante e, nella
  sua fase, «Carta» e «Sto».
- Chi non gioca la mano vede le due mani con le coperte di dorso, e di chi è il turno.
- Il suono «tocca a te» (`turnChime`) vale anche quando inizia la fase del banco.

**Telefono al centro** (`ActiveGame`). Il tavolo non cambia. Al posto di tastierino e «Vince…» ci sono due riquadri, banco
e sfidante, con le carte, la puntata, la frase di stato («Anna sta decidendo») e le carte rimaste. Se quel telefono è
del giocatore di turno, sotto compaiono i suoi tasti. La sua coperta resta di dorso e **si guarda tenendo premuto**; la
somma, che la rivelerebbe, si vede solo in quel momento.

**Accessibilità.** Ogni carta ha un nome («Sette di denari, matta»); le coperte altrui si leggono «Carta coperta». Il tener
premuto funziona anche da tastiera. Con le animazioni ridotte le carte compaiono senza volo.

## Skin

- Una skin descrive **solo l'aspetto**: colori, contorno, valori negli angoli, dorso. Regole, salvataggio e rete conoscono
  solo seme e valore.
- Può sostituire del tutto il disegno di una carta o del dorso, anche con un'immagine; ciò che non sostituisce usa il
  disegno comune. Proporzioni della carta fisse, 100×166.
- È una preferenza del telefono (`settings.ts`, `cardSkin`), mai condivisa: ognuno vede la sua. Valore mancante o
  sconosciuto: la skin iniziale, senza perdere le altre impostazioni.
- All'inizio c'è solo **«Da gioco»**: valore negli angoli, «½» sulle figure, stella sul settebello, dorso rosso. Finché è
  una sola, nel menu non c'è la scelta.
- Tutte e 40 le carte dipinte dal codice in SVG, originali, un po' più vicine alla tradizione napoletana delle bozze (semi
  più ornati, vesti più antiche). Asso di denari con l'aquila e tre di bastoni con il mascherone.

## Come è fatto

- **`carte/`: regole pure,** senza React né rete, tutte testate: mazzo e mescolata (Fisher–Yates con
  `crypto.getRandomValues`, senza sbilanciamento; sorgente casuale iniettabile), punteggio con matta, e la mano come
  macchina a stati: `(stato, mossa) → stato`, dove le mosse non valide non cambiano niente.
- **I soldi passano solo da `gameStore`.** L'esito chiama `playHand(sfidante, puntata, vincitore)` una volta. Le regole
  dei soldi non cambiano. L'unica azione nuova è il salto di un giocatore: usa `giroAfterHand` come una mano giocata,
  registra la cronologia come le altre mosse e scrive una voce di tipo nuovo (`skip`), senza `movements`. Non può essere
  `info`: `stats.ts` conta quelle voci per i giri del banco.
- **Salvataggio.** Mazzo, scarti e mano stanno in un campo facoltativo `cards` di `SavedGame`, accanto a `state` e
  `history`, **mai dentro `GameState`**: così Annulla non riporta indietro le carte e nessuna istantanea le copia per
  sbaglio. Esito e soldi si scrivono nello stesso salvataggio, quindi una ricarica non paga due volte. La versione resta 1;
  senza `cards` si gioca con il nostro mazzo. Un `cards` rovinato non butta la partita: si riparte da un mazzo nuovo,
  prima di dare le carte, con i soldi intatti.
- **Istantanea.** Con le carte dell'app porta `v: 2` e un campo `table`: id della mano, fase, chi gioca, puntata, carte
  scoperte, numero di coperte, somme pubbliche, carte rimaste, passo, esito. **Mai** le coperte o il mazzo. Con il nostro
  mazzo resta `v: 1`, identica a oggi. Una pagina vecchia che riceve `v: 2` chiede già da sola di aggiornarsi.
- **Carta privata:** `hands/<stanza>/<uid>` = id della mano, giocatore, carta. La scrive solo chi possiede la stanza, la
  legge solo quell'`uid`. L'`uid` viene da `claims`. Se il giocatore cambia telefono a mano in corso, si cancella la
  vecchia e si scrive la nuova. Si cancella alla fine della mano.
- **Mosse:** `moves/<stanza>/<uid>` = id della mano, passo, giocatore, tipo (`dai`, `punta`, `carta`, `sto`), importo in
  centesimi se punta, ora. La scrive solo quell'`uid`, se tiene il posto del giocatore; la legge chi possiede la stanza.
  Il telefono al centro la applica **solo se** mano e passo sono quelli correnti e il giocatore è di turno, e ogni mossa
  applicata fa avanzare il passo: doppi tocchi e arrivi in ritardo non fanno niente. La risposta è la nuova istantanea.
  Dopo il tocco i tasti si spengono fino a quella; dopo 8 secondi si può riprovare con la stessa mossa.
- **Presenza del telefono al centro:** `hosts/<stanza>`, scritta da chi possiede la stanza e tolta con `onDisconnect`;
  la leggono i telefoni collegati. Un telefono che sparisce di colpo può risultare presente ancora per un po': fino ad
  allora vale l'avviso dopo 8 secondi senza risposta *(scelta della sessione)*.
- Le mosse del telefono al centro che è anche di un giocatore seguono la stessa strada, senza passare dalla rete.
- **Canali.** `SyncChannel` cresce di quanto serve, con i test di contratto per Firebase e canale locale. `closeRoom`
  cancella anche `hands`, `moves` e `hosts`, senza rompersi se le regole pubblicate sono quelle vecchie.
- **Regole di accesso.** `firebase/database.rules.json` ha i tre rami nuovi, con i test nell'emulatore. Vanno
  **ripubblicate a mano prima** di usare le carte. Se mancano, il telefono al centro lo dice («Non riesco a dare le carte:
  le regole di Firebase vanno aggiornate») invece di aspettare in silenzio. Con il nostro mazzo non cambia niente.
- **Proposte di puntata:** con le carte dell'app `ProposalPanel`, «Modifica» e `betChange` non compaiono. Restano con il
  nostro mazzo.
- **Peso.** Carte, disegni e parte di rete si scaricano solo quando si gioca con le carte dell'app.
- **Tavolo fotorealistico** (`2026-12-22-tavolo-fotorealistico-design.md`): indipendente. Le carte sono HTML sotto il
  tavolo, sopra allo sfondo.

## Limiti dichiarati

- Chi possiede il telefono al centro può leggere mazzo e carte dagli strumenti del browser.
- Restano i limiti dell'accesso anonimo in `docs/todo.md`. Uno pesa di più: chi ha il link e prende il nome di un giocatore
  non collegato riceve le sue carte.
- «Annulla questa mano» si può usare anche per togliersi da una brutta mano: chiede conferma e tutti lo leggono.
- Più scritture verso Firebase a ogni mano: da verificare con i limiti del piano gratuito, già in `docs/todo.md`.

## Verifiche

- **Unità:** 40 carte diverse; punteggi con e senza matta, compresi tutti gli esempi sopra; pari; sballo; 7 e mezzo
  automatico; rimescolata al cambio del banco, a 2 carte e a metà mano, senza duplicati; mosse fuori turno, doppie e in ritardo; Annulla che non
  recupera carte; salto, anche dell'ultimo del giro, con giri e statistiche giusti; ricarica in ogni fase; salvataggi vecchi e rovinati.
- **Riservatezza:** durante una mano intera, nessuna istantanea contiene la coperta o il mazzo; nell'emulatore un altro
  `uid` non legge la carta e non scrive mosse per un posto non suo.
- **Browser** (canale locale, più pagine): una mano vinta, una persa, uno sballo, uno sbancato, il banco che è il telefono
  al centro, un telefono che esce e torna, una mano annullata, un giocatore saltato, giri finiti e si
  continua. I test di oggi restano verdi.
- **Telefoni veri:** due o tre, con il Firebase vero, anche su reti diverse. Si aggiunge a `docs/todo.md`.

## Ordine di consegna

1. Regole pure e mazzo disegnato, senza toccare l'app.
2. Canali, regole di accesso, carta privata e mosse.
3. Preparazione, schermate, ripresa, Annulla.

Le tre parti si pubblicano insieme: la scelta «Con le carte dell'app» compare solo alla fine.

## Lasciato a chi costruisce

Divisione dei file, nomi dei tipi, forma esatta di `table` e `cards`, ritentativi di rete (sul modello di quelli di oggi),
durata e forma dei voli delle carte, suono delle carte. A fine lavoro si aggiornano `CLAUDE.md`, `AGENTS.md`,
`firebase/SETUP.md` e `docs/todo.md`.

## Scelte fatte in costruzione

Prese mentre si costruiva, dove questo documento, il piano o il codice non dicevano o non erano d'accordo.

- **Scelta del mazzo** solo dove la condivisione è disponibile: senza, le carte non potrebbero arrivare a nessuno. Alla
  partenza il pannello di condivisione si apre da solo; se lo si chiude, resta il pulsante «Condividi la partita».
- **Limiti della puntata** identici a oggi (`isValidBet`): la regola su «Tutto» al primo giro spegne solo il pulsante.
- **Mosse** con nomi in inglese (`deal`, `bet`, `card`, `stand`) e senza id della mano: basta il passo, che non torna mai
  uguale, nemmeno con Annulla. Con un salvataggio rovinato riparte da un numero più alto di ogni altro.
- **`table` dice anche di chi è il banco della mano** in vista: dopo uno sbancato il banco è già passato.
- **«Le regole di Firebase vanno aggiornate»** compare solo quando il database rifiuta, non quando cade la rete. Chi ha la
  stanza può cancellare le mosse ma non scriverle.
- **«Il telefono di Anna non è collegato»** invece di «Anna non è collegata»: l'app non sa il genere.
- **Telefono al centro:** il tavolo tiene la stessa misura in ogni fase, perciò è un po' più basso che con il mazzo vero;
  mentre punta chi tiene quel telefono, le carte dei riquadri sono piccole. Mentre si aspetta un telefono, «Aspettiamo Anna»
  prende il posto delle carte rimaste.
- **Doppio tocco:** su tutti e due i telefoni i tasti riposano un terzo di secondo ogni volta che il tavolo cambia, così il
  secondo tocco non pesca un'altra carta e non dà la mano dopo.
- **Chi dà le carte quando il banco è di un altro telefono collegato** (deciso dall'utente dopo la prima prova dal vivo): sul
  telefono al centro si legge «Aspettiamo che Anna dia le carte», con sotto un tasto piccolo, «Dai tu le carte». Il tasto
  grande resta se il banco è di chi tiene quel telefono, o se il telefono del banco non è collegato.
- **Mano annullata:** le carte nuove vanno alla stessa persona, anche se era stata scelta fuori turno.
- **Bastoni marroni** con foglie, non verdi come nella bozza: con i nodi, verdi sembravano cactus.
- **Giri finiti** sul telefono di chi ha il banco: lo dice soltanto. Il banco si chiude dal telefono al centro.
- **Prove:** in sviluppo si può decidere l'ordine delle prime carte (`7-e-mezzo:mazzo`); non esiste nell'app pubblicata.
- **Limite noto:** con Firebase due schede dello stesso browser sono un telefono solo e ricevono la stessa carta coperta.
