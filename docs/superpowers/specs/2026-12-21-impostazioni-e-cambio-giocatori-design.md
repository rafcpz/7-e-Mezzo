# Impostazioni della partita e cambio giocatori

Stato: approvato dall'utente (21 dicembre 2026).

## Perché

L'app segue già le regole della serata di Raffaele, ma le ha fisse nel codice, e i giocatori sono fissati
all'inizio. Nella realtà della loro serata:

- il mazziere (il banco) gioca contro ogni giocatore, un giro dopo l'altro;
- al primo giro non si può puntare tutto il piatto, dal secondo sì;
- il terzo giro è facoltativo e di solito non se ne fanno più di tre, sennò la partita non finisce mai;
- qualcuno arriva a serata iniziata e qualcuno se ne va prima, ma solo quando il banco passa da un mazziere
  all'altro.

Obiettivo: rendere configurabili le regole della casa e permettere di entrare e uscire, senza rompere i conti.

## Obiettivi

1. **Impostazioni della partita**, scelte nella configurazione:
   - **Imposta** (oggi "ante" nel codice): il campo di oggi con i tasti rapidi.
   - **Tutto vietato al primo giro**: interruttore, acceso di default (come oggi).
   - **Giri per mazziere**: un numero (3 di default) oppure "senza limite".
2. **Cambio giocatori** quando il banco passa da un mazziere all'altro: aggiungere chi arriva, togliere chi se ne
   va, far rientrare chi era uscito.

## Non obiettivi

- Cambiare le regole a partita iniziata (si possono solo vedere).
- Entrare o uscire durante il banco di un mazziere.
- Saldare i conti tra giocatori: chi esce si porta via le sue monete vere, l'app ricorda solo il suo saldo.
- Altre regole della casa oltre alle tre sopra.

## Anti-obiettivi (sarebbe un fallimento anche se "funziona")

- L'invariante si rompe: la somma dei saldi di **tutti** i giocatori, usciti compresi, più il piatto deve restare 0.
- Chi esce sparisce dal riepilogo della serata o dalle statistiche.
- Una partita salvata con la versione di oggi non si apre più, o si apre con regole diverse da quelle di oggi.
- Il limite di giri blocca il gioco: suggerisce, non obbliga.
- Annulla non riporta esattamente com'era prima di un cambio giocatori.

## Decisioni prese con l'utente

- Le impostazioni si chiamano **"Impostazioni della partita"**.
- Le tre impostazioni sono quelle elencate sopra.
- Si entra e si esce **solo nel passaggio da un mazziere all'altro**: in quel momento nessuno ha il banco in mano,
  quindi il problema "esce il mazziere" non esiste.
- Chi esce **si porta via subito i suoi soldi** (monete vere sul tavolo): all'app basta ricordare il suo saldo.

## Decisioni mie (da controllare)

- **Dove:** un riquadro "Impostazioni della partita" nella configurazione, sotto i giocatori. L'imposta si sposta lì.
- **Valgono per tutta la partita** e si salvano con lei; nel menu della partita si possono vedere, non cambiare.
- **La partita dopo riparte dalle ultime usate**: le impostazioni scelte si ricordano sul dispositivo, a parte
  dalla partita salvata (come `settings.ts`), e propongono i valori della configurazione successiva.
- **Limite di giri:** quando il mazziere finisce l'ultimo giro consentito (es. il 3°), "Chiudi banco e passa il
  mazzo" diventa il pulsante principale con la scritta "3° giro finito: passa il mazzo". Si può continuare lo
  stesso. Con "senza limite" tutto resta come oggi.
- **Quando si cambia:** il passo "Chi entra, chi esce?" è disponibile mentre la nuova mano non è ancora iniziata,
  cioè dopo che il banco è passato (sbancato o "Chiudi banco") e prima di "Raccogli le puntate". Appare come
  un pulsante accanto a "Raccogli le puntate", non come una schermata obbligatoria. Non serve prima della prima
  raccolta (i giocatori si scelgono nella configurazione).
- **Chi entra:** saldo zero, va in fondo alla rotazione (sarà mazziere per ultimo).
- **Chi esce:** esce dalla rotazione; il suo saldo resta nel riepilogo finale e nelle statistiche, segnato
  "uscito". Se esce il mazziere appena designato, il banco passa al successivo. Al tavolo devono restare
  almeno 2 giocatori.
- **Chi rientra:** riprende il suo nome e il suo saldo da dove era (è la stessa persona nella stessa serata) e
  torna in fondo alla rotazione.
- **Annulla:** il cambio giocatori è una mossa come le altre: un solo passo di Annulla, con una voce nello storico
  ("Entra Marco", "Esce Anna con +3,20 €", "Rientra Anna"). Queste voci non muovono soldi.
- **Partite salvate oggi:** si aprono con le regole di oggi (Tutto vietato al primo giro, giri senza limite) e
  tutti i giocatori al tavolo.

## Approcci considerati

- **Cambio giocatori nel passaggio di banco (scelto):** rispetta la regola della casa e rende semplici i conti,
  perché nessuna mano è in corso e nessuno ha il banco.
- **Cambio giocatori in qualsiasi momento dal menu:** scartato, va contro la regola della casa e obbliga a
  decidere cosa fare del banco e del giro in corso.
- **Regole modificabili durante la partita:** scartato, complica Annulla e lo storico per un caso che non serve.

## Vincoli

- Le regole stanno nello store (`gameStore.ts`); l'interfaccia non ne contiene.
- I saldi restano derivati dallo storico (`computeBalances`), mai salvati a parte; ogni euro si conta una volta.
- Il piatto animato (`tavolo/`) non cambia: entrare e uscire non muove monete.
- Le statistiche della serata (`stats.ts`) ricostruiscono la rotazione dei mazzieri dallo storico e contano ogni
  voce `info` come un giro: le voci di entrata, uscita e rientro devono portare l'id del giocatore, non essere di
  tipo `info`, e `computeStats` deve seguire la rotazione che cambia.
- Il limite di giri conta i giri finiti: il suggerimento appare quando il mazziere ha completato l'ultimo giro
  consentito.
- Testi in italiano, importi all'italiana, "imposta" nell'interfaccia.
- Telefono in verticale come caso principale (375 px), il resto come oggi.

## Lasciato a chi costruisce

- La forma dei dati (per esempio un campo `rules` nello stato e un segno "uscito" sui giocatori) e se servono una
  nuova versione del salvataggio e una migrazione, purché le partite di oggi si aprano come descritto.
- L'aspetto del riquadro impostazioni e del passo "Chi entra, chi esce?", nello stile delle schermate attuali.
- Dove mostrare le regole in sola lettura durante la partita (menu).
- Test unitari per le regole e i conti, e un test nel browser per il cambio giocatori.
