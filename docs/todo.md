# Idee per il futuro

Funzionalità discusse e rimandate (dicembre 2026).

- **Tavolo ovale con le carte sopra,** per giocare con le carte dell'app: tavolo a tutto schermo sul telefono al
  centro (o un tablet), piatto più piccolo in mezzo, carte del banco sopra e dello sfidante sotto. Vanno rifatte le
  posizioni dei posti da 2 a 12 giocatori e trovato un posto ai tasti; qui le carte in WebGPU avrebbero senso. La prima
  versione le mette sotto il tavolo rotondo.
- **Chat vocale, come un push to talk,** per chi gioca a distanza con le carte dell'app (oggi si usa una chiamata a parte).
  Il modo più semplice, da confermare: si tiene premuto «Parla», il telefono registra pochi secondi e al rilascio il
  messaggio passa dalla stanza Firebase; gli altri lo sentono da soli, con scritto chi parla, e poi si cancella. Niente
  audio in diretta (WebRTC), quindi nessun server in più. Da valutare: un formato audio che si senta sia su iPhone sia su
  Android, consenso al microfono, primo tocco per far partire l'audio, peso sul piano gratuito, regole nuove, spenta quando
  si è allo stesso tavolo.
- **Monete nella stessa posizione su tutti i telefoni** (30 dicembre 2026; prima si prova una partita vera con i soli tagli
  uguali). Oggi l'istantanea dice quali monete ci sono nel piatto (`coins`), non dove: la fisica la fa ogni telefono per
  conto suo. Il modo scelto è la simulazione deterministica con correzione finale:
  - il telefono al centro simula il lancio in anticipo, senza disegnarlo, e manda con la mossa le posizioni di partenza, il
    seme dei numeri casuali e le posizioni finali;
  - ogni telefono, anche quello al centro, rifà lo stesso lancio con lo stesso seme, a passo di tempo fisso e da un punto di
    partenza uguale per tutti (oggi passo e partenza dipendono dallo schermo), e alla fine corregge le piccole differenze:
    `sin`, `cos` ed `exp` possono arrotondare in modo diverso da un browser all'altro. Chi entra dopo usa subito le finali;
  - misure con Node, non su un telefono: con 39 monete il calcolo prende in media 11 ms (30 al massimo) e le posizioni finali
    pesano circa 760 byte. Con lo stesso seme, una partenza diversa sposta le monete in media di mezzo diametro, un passo di
    tempo diverso di un decimo;
  - attenzione a: monete che sembrano tirate da una calamita (si giudica a occhio, su due telefoni veri); ordine nella pila,
    rotazione e faccia, che devono coincidere anche loro; mosse ravvicinate e «Annulla». Le regole non leggono mai le
    posizioni, e non si mandano di continuo mentre le monete cadono: troppe scritture per una decorazione.
- **Un server centrale,** dentro un progetto più ampio e non per il solo piatto (30 dicembre 2026). Oggi decide il telefono al
  centro e Firebase fa da tramite. Un server terrebbe viva la partita se quel telefono si spegne, farebbe da mazziere (così
  nessuno può sbirciare, vedi in fondo) e permetterebbe di giocare a distanza senza un telefono al centro. Costa un servizio
  da mantenere, forse da pagare; il gioco da soli e quello senza rete devono restare. Per le monete non basta da solo: anche
  il server dovrebbe mandare seme e posizioni, quindi il lavoro qui sopra resterebbe valido. Si può partire da `gameStore.ts`
  e dalle regole in `carte/`, che non dipendono da React.

## Prima di pubblicare

- **Mazzi regionali su telefoni veri:** le carte si leggono bene a grandezza naturale (motti degli assi trevisani a parte,
  che sono solo ornamento), la finestra «Mazzo» scorre bene, e chi conosce romagnole, piacentine, siciliane e trevisane
  le riconosce.
- **Prova su iPhone e Android veri** (l'anteprima nel browser non può simularli): suono delle monete e delle
  banconote all'inizio e dopo blocco schermo o chiamata, vibrazione (aptica), schermo sempre acceso (wake lock),
  avviso delle animazioni ridotte con il menu aperto, piatto pieno con il totale leggibile sul bordo senza coprire
  monete e banconote, scroll della pagina su schermo basso con le monete che restano nel piatto, layout in
  orizzontale, pannello "Chi entra, chi esce?" e sezione "Impostazioni della partita".
- **Tavolo fotorealistico su telefoni veri** (qui è provato solo con una GPU simulata): S25, un iPhone e un Android
  meno recente; fluidità con molte monete e banconote in volo, consumo e calore in una serata, le due luci del menu,
  schermo bloccato e ritorno, scroll su uno schermo basso, passaggio in orizzontale. Dove WebGPU manca deve restare
  il tavolo di prima, senza la voce "Luce del tavolo" nel menu.
- **Suono "tocca a te" sul telefono di chi punta,** su iPhone e Android: serve un tocco sulla pagina dopo averla
  aperta o ricaricata, e con l'interruttore silenzioso dell'iPhone può restare muto.
- **Puntata proposta, con due o tre telefoni veri e il Firebase vero** (i test usano solo il canale finto e
  l'emulatore): proporre da iPhone (Safari) e Android (Chrome) e vedere l'avviso e la vibrazione sul telefono del
  banco; "Tocca a te" e "Proponi" raggiungibili senza fatica su uno schermo basso, anche con la tastiera di
  "Altro" aperta; il conteggio dei telefoni che cala a schermo bloccato, pagina chiusa o rete persa e risale al
  ritorno; il banco che perde la rete e la ritrova mentre qualcuno propone.
- **Un telefono per giocatore, con due telefoni veri** (dopo aver ripubblicato le regole): il secondo vede il nome
  "già su un altro telefono"; il primo ricarica la pagina e tiene il nome; blocco dello schermo e ritorno, anche
  dopo qualche minuto, e passaggio da Wi-Fi a rete mobile (si riprende il posto, o torna "Chi sei?" se nel
  frattempo l'ha preso un altro).
- **Le carte dell'app, con tre o più telefoni veri,** anche su reti diverse, per una serata intera: fluidità dei voli su un
  telefono meno recente, carte leggibili al sole e da seduti. Già provato il 23 dicembre 2026 con il Firebase vero (un
  telefono al centro e un browser come secondo giocatore): 10 mani, risposte in circa 0,3 s, la propria carta tenuta
  premuta, il telefono al centro scollegato per 18 secondi e per 2 minuti a metà mano e poi ripreso da dov'era, il passaggio
  da Wi-Fi a 5G.
- **Giocatori guidati dall'app, su telefoni veri:** una partita da soli e una a un tavolo misto con due o tre telefoni e il
  Firebase vero; il ritmo delle pause (4 secondi prima che il banco dell'app dia le carte, 1-3 per le altre mosse) e se i
  caratteri danno gusto alla partita; schermo bloccato a metà mano e ritorno.
- **Apertura senza rete, su iPhone e Android veri** (serve il sito pubblicato): aprire l'app una volta con la rete, poi in
  modalità aereo, anche da un'icona nella schermata Home; tornare online dopo una nuova pubblicazione e vedere la versione nuova.

## Interfaccia, da sistemare

- **Carte dell'app, mani molto lunghe sul telefono al centro:** a 375 px, con nove carte, ne spuntano circa 12 px ognuna e il
  valore è piccolo. Sul telefono di chi gioca si leggono bene. Rimedio possibile: due righe dopo la sesta carta.

## Condivisione (Firebase) da tenere d'occhio

Esaminate il 23 dicembre 2026 stanze abbandonate, abusi e limiti: **per ora non si cambia nulla**. Se un giorno
serve, il consiglio è 1A + 2B + 3A (niente carta né piano a pagamento).

- **Stanze abbandonate:** quelle non chiuse con "Esci" o "Smetti di condividere" restano nel database, insieme
  alle proposte (`proposals/<codice>`; le presenze in `viewers` e i posti in `claims` spariscono da soli quando il
  telefono si scollega, ma non quelli presi da un'app modificata). Resta anche una stanza chiusa senza rete se poi
  si chiude la pagina: l'app ne dimentica il codice prima che la cancellazione riesca. Oggi si cancellano a mano da
  Realtime Database (`rooms`, `proposals`, `viewers`, `claims`, `hands`, `moves`, `hosts`). Lo spazio non è un problema (circa 3 KB a stanza);
  il fastidio è che nomi e saldi restano leggibili a chi ha il link. Possibilità:
  - **1A (consigliata), pulizia fatta dall'app:** ricordare le chiusure non riuscite e riprovarle; all'avvio
    cancellare la stanza di una partita ferma da più di 12 ore (chi guarda la vede già finita; riprendendo la
    partita si ripubblica con lo stesso link). Non copre un telefono che non riapre mai l'app;
  - 1B, in più una scadenza nelle regole: dopo 7 giorni chiunque riapra il vecchio link la fa cancellare;
  - 1C, pulizia quotidiana sul server (Cloud Functions): richiede il piano a pagamento (Blaze) e una carta.
- **Limiti del piano gratuito (Spark),** letti nella documentazione ufficiale il 23 dicembre 2026
  ([prezzi](https://firebase.google.com/pricing),
  [limiti](https://firebase.google.com/docs/database/usage/limits),
  [consumi](https://firebase.google.com/docs/database/usage/billing),
  [piani](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)): 100 connessioni insieme, 1 GB
  archiviato, 10 GB scaricati al mese. Una serata con 8 giocatori (stima: istantanee misurate da circa 3 KB,
  400-600 aggiornamenti, 8 telefoni che guardano) scarica 10-20 MB e usa 9 connessioni: circa 500 serate al mese, o
  11 tavoli insieme. Oltre le 100 connessioni le nuove sono rifiutate e le altre continuano; oltre i dati la
  condivisione si ferma fino al mese dopo. La partita sul telefono del banco va avanti comunque. Contano nei
  consumi anche le richieste negate dalle regole. Possibilità:
  - **3A (consigliata), restare su Spark** e attivare le email che avvisano prima del limite (console Firebase →
    campanella → impostazioni → Realtime Database; quella a limite raggiunto è già attiva). Correggere allora il
    passo 7 di `firebase/SETUP.md`: il budget di Google Cloud che indica serve solo con il piano a pagamento;
  - 3B, piano a pagamento: toglie il blocco, ma serve una carta e un abuso può costare denaro. Sconsigliato.
- **Con le carte dell'app si scrive di più:** ogni mossa è una scrittura del giocatore, una nuova istantanea e a volte una
  carta privata. La stima qui sopra vale per il mazzo vero: con le carte dell'app è da misurare. Anche consumando
  dieci volte tanto (200 MB a serata) resterebbero circa 50 serate al mese.
- **Limiti dell'accesso anonimo:**
  - con le carte dell'app pesa di più: chi ha il link e prende il nome di un giocatore non collegato riceve le sue carte
    coperte. Il link va dato solo a chi gioca;
  - chi ha il link può riempire la stanza di proposte e presenze, una per ogni account anonimo che si crea: le
    regole limitano la grandezza di ogni voce, non il loro numero, e il conteggio dei telefoni si può gonfiare;
  - per i posti (`claims`) basta un account solo: ne scrive quanti vuole, sotto identificativi di giocatori
    inventati, e ogni telefono che guarda li scarica tutti. Consuma la quota di dati scaricati e lo spazio (sul
    piano gratuito non costa denaro), e i posti di un'app ostile restano anche dopo che se n'è andata, finché la
    stanza non viene chiusa;
  - chi ha il link può scegliere in "Chi sei?" il nome di uno che non è collegato e proporre al suo posto: il
    banco vede "Anna propone…" e decide lui;
  - chi ha il link può tenere occupati tutti i nomi (con un'app modificata, anche da un telefono solo): gli altri
    li trovano "già su un altro telefono". Rimedio: "Smetti di condividere" e condividi di nuovo, con un link
    nuovo;
  - gli account anonimi si accumulano in Authentication → "Utenti";
  - se serve proteggersi di più:
    - **2B (consigliata), una regola più stretta** sui posti, solo per i giocatori che compaiono nell'istantanea:
      in `claims/$room/$player`, `.validate` con in più
      `root.child('rooms').child($room).child('snapshot').val().contains('\"id\":\"' + $player + '\",\"name\":')`
      (scritta come va nel JSON). Provata sull'emulatore prima delle carte dell'app (da riprovare): blocca i posti inventati e non richiede modifiche
      all'app. Le stanze finte dei test vanno riempite con dei giocatori, e 4 test di `rules.emulator.ts` che usano
      giocatori inventati vanno aggiornati. Le regole vanno poi ripubblicate a mano. Non impedisce di occupare i
      nomi veri;
    - 2C, App Check con reCAPTCHA Enterprise: gratis fino a 10.000 verifiche al mese (circa 130 serate), ma
      aggiunge un servizio di Google al sito, può bloccare amici in regola e non ferma chi usa il sito vero con il
      link;
    - gli account anonimi si possono lasciar stare: il limite è 100 milioni.
- **Chi ha il telefono al centro può sbirciare:** con gli strumenti per sviluppatori del browser si leggono dal salvataggio
  le carte del mazzo, le carte coperte e i caratteri segreti dei giocatori dell'app. Sugli altri telefoni non arrivano. Per
  impedirlo servirebbe un server che fa da mazziere; nasconderli meglio nel salvataggio renderebbe solo più scomodo guardare.
- **Due schede dello stesso telefono** (Firebase) condividono lo stesso utente anonimo: contano una volta sola, e
  chiudendone una il telefono sparisce dal conteggio finché l'altra non torna in primo piano. Condividono anche il
  posto: possono essere lo stesso giocatore, e per il database sono un telefono solo. Con le carte dell'app ricevono la
  stessa carta coperta: ogni giocatore deve avere il suo telefono (o un altro browser).
- **Il posto dura finché il telefono è collegato:** a schermo bloccato a lungo o senza rete il nome torna libero e
  un altro può prenderlo; al ritorno il primo se lo riprende se è ancora libero, altrimenti torna a "Chi sei?".
- **"Il banco ha ricevuto la tua proposta di …"** resta sul telefono di chi ha proposto finché dura il turno, anche se poi
  il banco cambia o azzera l'importo.
