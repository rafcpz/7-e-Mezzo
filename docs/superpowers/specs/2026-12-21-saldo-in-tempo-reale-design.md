# Saldo in tempo reale su un altro telefono

Stato: bozza da approvare (21 dicembre 2026). Approccio e proposta di puntata già scelti con l'utente.

## Perché

Al tavolo i soldi veri passano di mano con le monete, ma l'app gira su un solo telefono: quello di chi tiene il
banco. Chi gioca e vuole sapere "quanto sono in più o in meno?", "di chi è il banco?", "a che giro siamo?" deve
chiedere o sporgersi sul telefono di un altro. Un giocatore, dal proprio telefono, deve poter vedere in tempo
reale il proprio saldo e lo stato della partita. In un secondo momento deve anche poter proporre la propria
puntata dal telefono, senza che le regole si spostino fuori dal telefono del banco.

Di solito c'è internet sui telefoni al tavolo. Una variante offline è desiderabile ma non è l'obiettivo di questa
prima versione.

## Obiettivi

1. **Fase 1, sola lettura.** Il telefono che tiene la partita ("telefono del banco") può **condividerla**. Gli
   altri aprono un link (o inquadrano un QR), scelgono chi sono e vedono in diretta:
   - il proprio saldo, in evidenza;
   - il piatto, chi ha il banco, il giro del mazziere, chi sta sfidando;
   - i saldi di tutto il tavolo (già visibili oggi a chiunque guardi il telefono del banco);
   - le ultime mani dello storico.
2. **Fase 2, proposta di puntata.** Quando tocca a lui come sfidante, il giocatore sceglie l'importo sul proprio
   telefono; l'importo compare **già compilato** sul telefono del banco, che lo valida con le regole di oggi.
   Chi vince la mano lo decidono ancora le carte: "vince / perde" lo conferma il banco.
3. La condivisione è una **scelta consapevole**: spenta di default, con un avviso chiaro su quali dati escono dal
   telefono.

## Non obiettivi

- Account, login, registrazione dei giocatori.
- Giocare dal telefono dell'altro oltre alla proposta di puntata (niente "vince/perde", niente annulla, niente
  cambio giocatori dai telefoni degli altri).
- Storico di serate sul server, statistiche online, chat.
- Funzionamento senza internet, anche come ripiego (il QR con istantanea è stato valutato e scartato dall'utente).
- Più telefoni che tengono la partita contemporaneamente, o passaggio della partita da un telefono all'altro.
- Sicurezza forte contro chi si spaccia per un altro giocatore al tavolo (vedi vincoli).

## Anti-obiettivi (sarebbe un fallimento anche se "funziona")

- Un telefono che guarda può cambiare lo stato della partita. Solo il telefono del banco applica le regole.
- Il gioco rallenta, si blocca o perde mosse se la rete manca: il gioco non aspetta mai la sincronizzazione (come
  per le animazioni del piatto).
- Escono più dati del necessario (lo storico completo, id interni, impostazioni) o restano online dopo la serata.
- La condivisione parte senza che chi tiene il banco lo sappia.
- Il telefono che guarda mostra un saldo diverso da quello del banco, senza dirlo.
- Il pacchetto del gioco diventa sensibilmente più pesante per chi non condivide né guarda.
- Una partita salvata oggi non si apre più.

## Decisioni prese con l'utente

- **Strada A: servizio online in tempo reale.** Il banco pubblica ogni nuovo stato, gli altri si abbonano.
  Scelto per l'affidabilità: chi riapre la pagina ritrova subito l'ultimo stato, anche se il banco è in standby.
- La prima versione è **sola lettura**; la puntata dal telefono viene dopo.
- Puntata dal telefono = **proposta** che il banco valida e conferma. Le regole restano nello store del banco.
- Il servizio indicato è Firebase (Realtime Database). Chi costruisce può scegliere Firestore se offre la
  scadenza automatica dei dati su un piano gratuito (vedi "Lasciato a chi costruisce").

## Approcci considerati

1. **Servizio online in tempo reale (scelto).** Pro: affidabile, riconnessione semplice, la coda delle proposte è
   naturale. Contro: serve un account del proprietario del progetto, le regole d'accesso vanno scritte, nomi e
   importi passano da un servizio esterno (mitigato dalla minimizzazione dei dati, vedi sotto).
2. **Telefono a telefono (WebRTC, es. PeerJS).** Nessun backend e nessun dato sul server; è la più riservata.
   Scartata: tra Wi-Fi e rete mobile il collegamento spesso non si crea senza un server di rinforzo, e se il
   banco ricarica la pagina o il browser sospende la scheda, tutti devono riconnettersi.
3. **Solo QR con istantanea nel link (offline, non in tempo reale).** Nessuna infrastruttura, dati solo nella parte
   del link dopo `#`, che il browser non invia a nessun server. Scartata dall'utente: non è in tempo reale e non
   permette le puntate. Non fa parte di nessuna fase.

## Come funziona (in breve)

**Una sola forma di dati per chi guarda: l'istantanea.** Il telefono del banco non pubblica il suo stato interno
(`GameState`, storico completo, cronologia di annulla): pubblica una **istantanea** derivata, con versione:

- nome e id di ogni giocatore, saldo, se è il mazziere, se è uscito (dal cambio giocatori in corso di sviluppo);
- piatto, imposta, giro del mazziere, sfidante selezionato, se "Tutto" è consentito, puntata minima;
- le ultime ~10 voci dello storico (testo già in italiano e importo);
- istante dell'ultimo aggiornamento e un contatore crescente.

Chi guarda **non calcola nulla dallo storico**: mostra l'istantanea. I saldi vengono da `computeBalances` sul
telefono del banco, quindi la regola "somma dei saldi + piatto = 0" resta garantita in un solo punto.

**Telefono del banco.** Un livello di sincronizzazione ascolta lo store (come già fa `plateDirector.ts`, fuori da
React), costruisce l'istantanea e la pubblica a ogni cambiamento. Non entra nelle regole e non le legge il
contrario. Se la rete manca, riprova in silenzio e ripubblica l'ultimo stato quando torna.

**Stanza.** "Condividi partita" (nel menu della partita) crea una stanza con un codice che è un **GUID** (UUID v4
casuale, generato con `crypto.randomUUID()`, non derivato da nomi né da orari), mostra link e QR (il QR contiene
solo il link alla stanza, mai dati della partita), e indica "N telefoni collegati" se il servizio lo permette. Il codice stanza è salvato
sul dispositivo (a parte dalla partita) così, se il banco ricarica la pagina o riprende la partita, si ricollega
alla stessa stanza. "Esci" (e "Smetti di condividere") **cancella la stanza**.

**Telefono che guarda.** Il link `…/7-e-Mezzo/#/guarda/<codice>` apre una pagina leggera (nessuno store di
partita, nessuna regola). Alla prima apertura chiede "Chi sei?" con l'elenco dei giocatori, e ricorda la scelta
per quella stanza; si può cambiare. Mostra il saldo in grande (stesso formato `formatBalance`, verde/rosso), poi
piatto, banco, giro, tutto il tavolo e le ultime mani. Indica "In diretta" oppure "Non aggiornato da N s" se la
connessione cade; a partita finita (stanza cancellata) mostra "La partita è finita" con l'ultimo saldo noto.
Tiene lo schermo acceso (come `useWakeLock.ts`). Testi in italiano, importi all'italiana, telefono in verticale.

**Fase 2: proposta di puntata.** Sul telefono di chi guarda compaiono, quando lo sfidante selezionato è lui,
i tasti di puntata (stesso modo di costruirla di `HandControls`: monete e banconote, minimo = imposta o piatto
residuo, "Tutto" disabilitato al primo giro, regole prese dall'istantanea) e un pulsante "Proponi". La proposta
(id giocatore, importo, un numero crescente) viene scritta in una coda della stanza. Il telefono del banco la
legge e **la accetta solo se**: viene dal giocatore che è lo sfidante selezionato in quel momento, l'importo passa
`validateAmount` e il minimo (`minimumBet`/`isAtLeastMinimum`), ed è più recente dell'ultima già applicata.
Se accettata, compila il campo puntata di `ActiveGame` con l'importo e mostra "Anna propone 0,50 €"; il banco può
cambiarla e poi preme "vince" o "perde" come oggi. Una proposta non valida o fuori turno viene scartata e il
telefono di chi guarda lo sa ("non è il tuo turno"). Il telefono del banco **non applica mai** una mano da solo.

## Vincoli

- App statica su GitHub Pages sotto `/7-e-Mezzo/`: il collegamento diretto a una pagina deve usare l'indirizzo con
  `#`, perché non c'è un server che riscriva i percorsi.
- Nessun segreto nel pacchetto. La configurazione pubblica di Firebase (chiavi web) è pubblica per progettazione;
  la sicurezza sta nelle **regole di accesso** del database, che fanno parte del lavoro e vanno scritte e testate:
  la stanza si legge solo conoscendo il codice (nessun elenco delle stanze), si scrive solo dal telefono che l'ha
  creata (identità anonima del servizio), le proposte le può scrivere chiunque conosca il codice e solo nel proprio
  ramo, e le dimensioni sono limitate.
- Dati minimi: solo l'istantanea (nomi, saldi, piatto, banco, giro, ultime mani). Niente storico completo, niente
  cronologia di annulla, niente impostazioni del dispositivo.
- Scadenza: la stanza si cancella con "Esci"/"Smetti di condividere"; le istantanee più vecchie di 12 ore sono
  considerate finite da chi guarda. Cosa succede a una stanza abbandonata (il banco non ha mai premuto "Esci")
  dipende dal servizio: va risolto in costruzione (vedi sotto) e dichiarato nell'avviso.
- Avviso alla prima condivisione: "I nomi e i saldi di questa partita verranno inviati a Google Firebase finché
  condividi. Chiunque abbia il link può vederli." con scelta esplicita. Spenta di default e a ogni partita nuova.
- Il pacchetto del servizio si carica **solo** quando si condivide o si guarda (caricamento differito): chi gioca
  senza condividere non scarica nulla in più.
- Il telefono che guarda non importa lo store, i suoni, né il piatto animato.
- Nessuno spoofing al tavolo: chi sceglie un altro nome in "Chi sei?" vede lo stesso tabellone (che al tavolo è
  già pubblico), e in fase 2 il banco vede "Anna propone…" e conferma l'esito, quindi un imbroglio si nota. Non si
  cerca di impedirlo con un login.
- Le regole restano nello store (`gameStore.ts`); le proposte arrivano a `ActiveGame` come cambiamento del campo
  puntata, non come nuova azione di regole. L'istantanea include lo sfidante selezionato, che oggi è stato di
  interfaccia di `ActiveGame`: il livello di sincronizzazione lo riceve da lì senza spostarlo nello store.
- Annulla, cambio giocatori, "uscito", sbancato: l'istantanea si ricostruisce dallo stato corrente a ogni
  cambiamento, quindi segue da sola ogni mossa (anche l'annulla) senza casi speciali.
- Il lavoro in corso su impostazioni e cambio giocatori (`2026-12-21-impostazioni-e-cambio-giocatori-design.md`)
  cambia la forma di `GameState`: l'istantanea si costruisce con una funzione pura che si adatta a quella forma,
  non copia lo stato.

## Fasi

1. **Fase 1:** istantanea (funzione pura + test), servizio e regole di accesso, "Condividi partita" sul telefono
   del banco, pagina "guarda" con "Chi sei?". Consegna utile da sola.
2. **Fase 2:** coda delle proposte, tasti di puntata sulla pagina "guarda", accettazione e compilazione del campo
   puntata sul telefono del banco. Ha il suo piano.

## Lasciato a chi costruisce

- Realtime Database oppure Firestore: scegliere quello che permette una **scadenza automatica** dei dati (o una
  pulizia) senza piano a pagamento; verificare limiti e condizioni del piano gratuito al momento della
  costruzione. Se nessuno la offre, la pulizia si fa quando il banco avvia o chiude una condivisione e si dichiara.
- La forma esatta di istantanea e proposta, la versione del formato, e come gestire un'istantanea di versione più
  nuova di quella che la pagina conosce ("aggiorna la pagina").
- L'aspetto della pagina "guarda" e del pannello "Condividi partita", nello stile delle schermate attuali; dove
  mostrare link, QR e numero di telefoni collegati. Come generare il QR (preferibilmente senza una libreria
  pesante, o caricata solo quando serve).
- La vista da aggiungere in `types.ts`/`App.tsx` per la pagina "guarda" e come riconoscere l'indirizzo con `#`.
- Come simulare il servizio nei test: un canale finto in memoria per i test di unità e del browser (non si
  parla col servizio vero nei test); regole di accesso provate con l'emulatore del servizio se disponibile.
- L'intervallo massimo di pubblicazione (raggruppare cambiamenti ravvicinati) e le dimensioni massime accettate.
- Dove salvare codice stanza e scelta "Chi sei?" nel dispositivo (chiavi separate, mai nella partita salvata).
