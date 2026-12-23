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

## Prima di pubblicare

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
- **Le carte dell'app, con due o tre telefoni veri e il Firebase vero** (dopo aver ripubblicato le regole; qui sono provate
  solo con il canale finto e l'emulatore), anche su reti diverse: una serata intera con un telefono a testa; una mano con
  il telefono al centro che è anche di un giocatore, tenendo premuta la propria carta (su iPhone non deve comparire il menu
  o la selezione); schermo bloccato e ritorno a metà mano, su chi gioca e sul telefono al centro; quanto passa tra il tocco
  e la carta; fluidità dei voli su un telefono meno recente; carte leggibili al sole e da seduti.

## Interfaccia, da sistemare

- **Carte dell'app, mani molto lunghe sul telefono al centro:** a 375 px, con nove carte, ne spuntano circa 12 px ognuna e il
  valore è piccolo. Sul telefono di chi gioca si leggono bene. Rimedio possibile: due righe dopo la sesta carta.

## Condivisione (Firebase) da tenere d'occhio

- **Stanze abbandonate:** quelle non chiuse con "Esci" o "Smetti di condividere" restano nel database, insieme
  alle proposte (`proposals/<codice>`; le presenze in `viewers` e i posti in `claims` spariscono da soli quando il
  telefono si scollega, ma non quelli presi da un'app modificata). Oggi si cancellano a mano da Realtime Database
  (`rooms`, `proposals`, `viewers`, `claims`); decidere se serve una pulizia o una scadenza automatica.
- **Limiti del piano gratuito (Spark):** non ancora verificati (connessioni contemporanee, dati scaricati); ora
  si collegano e accedono anche i telefoni che guardano. Controllarli nella documentazione di Firebase e
  impostare un avviso di quota.
- **Con le carte dell'app si scrive di più:** ogni mossa è una scrittura del giocatore, una nuova istantanea e a volte una
  carta privata. Da misurare una serata vera contro i limiti del piano gratuito.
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
  - se serve proteggersi di più: App Check.
- **Due schede dello stesso telefono** (Firebase) condividono lo stesso utente anonimo: contano una volta sola, e
  chiudendone una il telefono sparisce dal conteggio finché l'altra non torna in primo piano. Condividono anche il
  posto: possono essere lo stesso giocatore, e per il database sono un telefono solo. Con le carte dell'app ricevono la
  stessa carta coperta: ogni giocatore deve avere il suo telefono (o un altro browser).
- **Il posto dura finché il telefono è collegato:** a schermo bloccato a lungo o senza rete il nome torna libero e
  un altro può prenderlo; al ritorno il primo se lo riprende se è ancora libero, altrimenti torna a "Chi sei?".
- **"Il banco ha ricevuto la tua proposta di …"** resta sul telefono di chi ha proposto finché dura il turno, anche se poi
  il banco cambia o azzera l'importo.
