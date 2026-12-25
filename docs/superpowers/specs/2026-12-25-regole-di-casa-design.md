# Regole di casa: matta, redda, 4 bruciati e banco senza pagare

Data: 2026-12-25. Decisioni prese in chat con chi usa l'app. **[mia]** segna le scelte fatte da chi scrive, da
correggere leggendo.

## Perché

L'app deve parlare e giocare come si gioca a quel tavolo. Oggi chiama «matta» la carta jolly, usa come jolly il 7 di
denari, rimescola troppo tardi e non conosce i 4 bruciati né il banco senza pagare.

**Non si fa:** mostrare l'ultima carta del mazzo, ricordare di guardarla con il mazzo vero, il banco senza pagare con le
carte in app (lì la mescolata non può essere sbagliata). Non cambia chi riceve il banco dopo uno sbancato: resta chi viene
dopo nel giro.

## Le regole

### 1. La matta è chi dà le carte

- Su ogni schermo la **persona** che dà le carte è «la matta»: «Giri per matta», «Giri da matta», «Marco è la matta», «Sei
  tu la matta», «anche la matta», «La matta passa ad Anna», «Chiudi banco e passa la matta», «Inizia il Giro 2 per questa
  matta», «aspetto la matta…».
- «Banco» resta nelle parole del gioco: «Banco!», «Banco − 0,20 €», «Carta e banco», «Bene banco», «Chiudi banco»,
  «sbancato», «Vince il banco», «vince la mano contro il banco». **[mia]**
- «La partita finisce quando»: «Tutti hanno fatto la matta» / «Tutti hanno fatto almeno 3 giri». **[mia]**
- Le frasi già scritte nello storico di una partita salvata restano com'erano. Nel codice `dealer` non cambia nome.

### 2. La redda è il re di denari (carte in app)

- Il re di denari è la jolly, con le regole di prima: da mezzo punto a 7, sempre il valore migliore. Da sola vale 7.
- Il 7 di denari vale 7 come gli altri.
- Si legge «Re di denari, redda». La stella passa dal 7 al re, nei mazzi che hanno i segni negli angoli.
- I giocatori dell'app ne tengono conto. Nel codice `MATTA` diventa `REDDA`.

### 3. Quando si rimescola (carte in app)

Prima di dare una mano si rimescolano tutte e 40 le carte se:

- restano **4 carte o meno** (oggi 2);
- è **uscita la redda**, anche coperta, anche in una mano annullata: vuol dire che non è più nel mazzo, e basta guardare
  quello, senza dati nuovi;
- è passata la matta (come oggi).

La mano in corso finisce sempre con il mazzo che ha. Se finisce il mazzo a metà mano si rimescolano gli scarti, come oggi.
Con la redda scoperta a fine mano si legge «È uscita la redda: si rimescola», su tutti i telefoni. **[mia]**

**La redda non è mai l'ultima carta, e per il resto la mescolata è la più casuale possibile.** Prima si estrae l'ultima
carta tra le 39 che non sono la redda, poi si mescolano le altre 39: ogni ordine ammesso ha esattamente la stessa
probabilità. I numeri vengono dal generatore crittografico del telefono, senza sbilanciamenti. Lo controllano prove
statistiche. Non si mostra niente.

### 4. I 4 si possono bruciare (carte in app, da scegliere)

- Nelle regole: interruttore «I 4 si possono bruciare», spento all'inizio e poi ricordato. Si vede solo con le carte in
  app, anche in «Gioco da solo».
- Si può bruciare **qualsiasi 4**, coperto o scoperto, finché non si sta: chi sfida anche prima di puntare, la matta quando
  tocca a lei. (La prima versione valeva solo per un 4 da solo in mano: corretta in chat.)
- Con altre carte in mano il 4 va via e basta: con 4 e 7 si resta con il 7 e si sceglie se pescare o stare. Se il 4 era
  l'unica carta ne arriva un'altra, coperta per chi sfida e scoperta per la matta; se è un 4, si può bruciare anche quello.
- **Se si sballa con un 4 che basta a salvarsi, si brucia da solo**, senza chiederlo: sballare non conviene mai. Se si sballa
  lo stesso, la mano è persa.
- Bruciato il 4 coperto con altre carte in mano, non resta niente di coperto: tutti vedono quanto ha chi sfida.
- Con due 4 va via l'ultimo pescato, così quello coperto resta coperto. **[mia]**
- Sul proprio telefono e in «Gioco da solo» il tasto «Brucia il 4» c'è ogni volta che si ha un 4. Sul telefono al centro,
  che tutti vedono, c'è sempre per un 4 scoperto; per uno coperto solo mentre si tiene premuta la carta. Lì si preme
  scivolando sul tasto senza alzare il dito, o con un altro dito.
- Tutti leggono «Anna ha bruciato un 4» (o «due 4») finché dura la mano. **[mia]**
- Bruciare non muove soldi e non conta come mano giocata. «Annulla» annulla la mano intera, come oggi.
- **Giocatori dell'app:** con un 4 rischiano di più, perché possono tornare indietro: chiedono carta fino a circa un punto
  oltre il loro solito. Un 4 da solo lo cambiano subito 4 volte su 100 il prudente, 8 l'equilibrato, 25 lo spericolato:
  tenerlo e chiedere carta fa vincere circa 45 mani su 100, cambiarlo circa 38 (7.000 mani simulate per caso, contro una
  matta che guarda le carte scoperte). **[mia]**

### 5. Banco senza pagare (mazzo vero, da scegliere)

La matta non ha fatto vedere l'ultima carta del mazzo e qualcuno se ne accorge.

- Nelle regole: interruttore «Banco senza pagare», spento all'inizio e poi ricordato. Si vede solo con il mazzo vero.
  Sotto: «Se la matta non mostra l'ultima carta, chi se ne accorge gioca tutto il piatto senza rischiare.»
- Durante il giro, accanto a «Chiudi banco» (più corto, per fare posto) c'è «Banco senza pagare». Apre un pannello:

```
  Banco senza pagare                    ×
  Chi l'ha chiamato?
  ( Anna )  ( Bruno )  ( Carla )

  [ Vince Anna       ]  [ Vince Marco    ]
  [ prende 2,40 €    ]  [ Anna non paga  ]
```

- Lo chiama chiunque sia al tavolo tranne la matta, anche fuori turno, anche chi ha già giocato, anche al primo giro
  quando «Banco!» è vietato.
- **Vince:** prende tutto il piatto. È uno sbancato a tutti gli effetti: monete, statistiche, la matta passa.
- **Perde:** nessun soldo si muove. Il giro riprende da dov'era e chi ha chiamato può ancora giocare il suo turno. Il
  pannello si chiude con «Rimescolate e mostrate l'ultima carta». **[mia]**
- In tutti e due i casi resta una riga nello storico, e «Annulla» la toglie.
- Non conta come mano del giro: né per i «Giri da matta», né per i giri interi che decidono la fine della partita.
  **[mia]**
- Se nessun giro è in corso il tasto non c'è: il piatto è vuoto.

## Approcci

**Come viaggia «Brucia il 4» dai telefoni**

- **Una mossa nuova, `burn` (scelta).** Chiara e controllata come le altre. Costa una ripubblicazione delle regole di
  Firebase, a mano, come già fatto per le carte.
- **Riusare una mossa esistente** (per esempio «carta» prima di puntare). Niente da ripubblicare, ma per la matta «carta»
  vuol dire già un'altra cosa: scartata.

**Dove sta il banco senza pagare**

- **Un pannello suo (scelto).** Non tocca i tasti della puntata, e lì può sceglierlo anche chi ha già giocato, che sul
  tavolo ha il posto spento.
- **Una puntata speciale tra i tasti.** Un tocco in meno, ma un tasto raro in mezzo a quelli di ogni mano, facile da
  premere per sbaglio: scartato.

## Vincoli per chi costruisce

- `GameRules` prende `burnFours?` e `freeBank?`, facoltativi: assenti vuol dire no. Vanno letti in `storage.ts` e
  `settings.ts`. Una partita salvata continua con tutti e due spenti e con la redda nuova; il salvataggio resta versione 1.
- `Hand` tiene i 4 bruciati, per lato, fino alla fine della mano; poi vanno negli scarti. `parseCards` li conta nelle 40 e
  accetta i salvataggi che non li hanno.
- **Segreto:** nello snapshot vanno i 4 già bruciati e se la regola è accesa, **mai** «può bruciare adesso»: direbbe a tutti
  che la carta coperta è un 4. È il telefono a guardare la propria carta.
- `Hand.bare` dice che la carta coperta di chi sfida non c'è più: allora `challenger[0]` è pubblica e non si manda in privato.
- Il telefono di chi brucia non deve mostrare di nuovo il 4 mentre aspetta la carta nuova: una carta che è già tra i
  bruciati non è più la sua.
- `BotView` riceve la regola e i 4 bruciati, che escono anche dal conto delle carte non viste.
- La riga dello storico del banco senza pagare ha un segno suo (`free`), così `stats.ts` non la conta come mano. Quando si
  perde usa un `type` che esiste già, perché un tipo nuovo farebbe rifiutare lo snapshot alle pagine non ricaricate.
- Il tavolo non deve cambiare misura con i tasti nuovi: provare a 360×640 e con il telefono in orizzontale.
- **Regole di Firebase:** `burn` tra i `kind` di `moves`, prova in `npm run test:rules`, avviso in `firebase/SETUP.md`. Vanno
  pubblicate prima dell'app. Con quelle vecchie funziona tutto, tranne «Brucia il 4» dai telefoni collegati.
- Non serve svuotare il database: contiene solo le partite condivise in corso. Le partite salvate stanno sul telefono.

## Prove

- **Unità:** redda e 7 di denari nei punteggi; redda mai in fondo e mescolata equilibrata; rimescolata con 4 carte, con 5
  no, e dopo la redda (scoperta, coperta, mano annullata); bruciare da solo o con altre carte, coperto o scoperto, due volte
  di fila, sballando, dopo essersi fermati, con la regola spenta; le 40 carte sempre tutte; nessun segreto nello snapshot; scelte dei giocatori dell'app;
  banco senza pagare vinto e perso, saldi + piatto = 0, statistiche, giri interi, annulla.
- **Browser:** bruciare dal telefono al centro, da un telefono collegato e giocando da soli; banco senza pagare vinto e
  perso; interruttori visibili solo dove servono e ricordati; parole «matta» al posto di «mazziere».
- `CLAUDE.md` va aggiornato con parole e regole nuove.
