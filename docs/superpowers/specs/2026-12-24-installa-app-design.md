# «Installa l'app»

Stato: approvato dall'utente (24 dicembre 2026).

## Perché

Chi tiene il telefono del tavolo deve poter aprire «7 e Mezzo» come un'app: la sua icona, a tutto schermo, senza cercare il
sito ogni volta. Senza rete si apre già (`offline/`).

## Cosa si vede

- **Pulsante** «Installa l'app» sotto il riquadro della preparazione, discreto. Nessun avviso che si apre da solo.
- **Android, Chrome ed Edge**: il tocco apre la richiesta del sistema. Chi dice di no può riprovare quando il browser lo permette.
- **iPhone e iPad**: Apple non lascia installare con un pulsante. Il tocco apre un pannello con i passi: Condividi →
  «Aggiungi alla schermata Home» → «Aggiungi».
- **Dove non si può** (altri browser, pagine aperte dentro un'altra app) e nell'app già installata il pulsante non c'è.
- **Icona**: «7½» oro su panno verde. Nome: «7 e Mezzo». Si apre a tutto schermo, in verticale o in orizzontale.

## Limiti accettati

- Su iPhone l'app installata ha una memoria sua: una partita iniziata in Safari non passa. Il pulsante quindi c'è solo nella
  preparazione, dove non c'è una partita salvata, e il pannello lo dice.
- Niente pulsante a chi entra dal link: su iPhone il link si apre nel browser, e l'app parte dalla preparazione.

## Non obiettivi

Store, notifiche, aggiornamenti annunciati, istruzioni per i browser che installano solo dal loro menu (Firefox su Android,
Safari su Mac). Regole, soldi, carte e condivisione non cambiano.

## Approcci

1. **Sito installabile (scelto)**: manifesto, icone e pulsante sopra il service worker che c'è già. Nessuna dipendenza.
2. App negli store con un contenitore: account a pagamento, revisione, un secondo progetto da mantenere.
3. Solo il manifesto, senza pulsante: quasi nessuno trova la voce nel menu del browser.

## Scelte mie

- Un link di partita, su Android, può aprirsi nell'app installata, dove non c'è la barra degli indirizzi: da una partita finita
  o da un link sbagliato non si uscirebbe più. Lì, solo nell'app installata, c'è «Vai alla schermata iniziale».
- `id` del manifesto omesso: vale `start_url`, cioè `/7-e-Mezzo/`, e non si confonde con altri siti dello stesso dominio.
