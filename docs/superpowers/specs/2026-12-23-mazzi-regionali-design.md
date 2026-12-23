# Mazzi regionali per le carte dell'app

Stato: approvato dall'utente (23 dicembre 2026), che ai due mazzi proposti ha aggiunto siciliane e trevisane.

## Che cosa si vuole

Giocare con le carte della propria zona. Cinque mazzi: **napoletane** (quelle di prima, «Da gioco», con il nuovo nome),
**romagnole, piacentine, siciliane, trevisane**.

- Ogni telefono sceglie il suo, senza cambiare quello degli altri: niente passa in rete, regole e partite salvate non
  cambiano. La scelta vale subito, anche a mano in corso, e resta dopo la ricarica.
- Telefono al centro: voce «Mazzo» nel menu, solo con le carte dell'app. Telefono di chi gioca: tasto «Mazzo» accanto a
  «Non sei tu?». Aprono la stessa finestra, con tre carte di esempio per mazzo.
- In tutti i mazzi restano valori negli angoli, «½» sulle figure e stella sul settebello.
- Disegni originali in SVG: dalla tradizione si prende l'iconografia, mai il disegno di un mazzo in commercio.

- **Elementi della zona** (chiesti dall'utente visti i disegni): uno al centro dei quattro e uno grande sul dorso. Solo
  monumenti antichi, maschere e simboli tradizionali, piante e oggetti: niente che abbia un autore.
  - Napoletane: Vesuvio, Pulcinella (anche dorso), cornetto, mandolino.
  - Romagnole: Ponte di Tiberio, uva, vela dei pescherecci, caveja; sul dorso il gallo delle tele stampate.
  - Piacentine: Palazzo Gotico (anche dorso), Ponte Gobbo di Bobbio, campanile del Duomo con l'angelo, pioppo del Po.
  - Siciliane: Etna, carretto, pesce spada, fico d'India; trinacria sul tre di denari e sul dorso.
  - Trevisane: gondola (anche dorso), mulino, uva bianca sul quattro di spade, radicchio sul due di spade; il quattro
    di bastoni non ha posto, perché i bastoni si incrociano al centro.

- **Dopo la critica** (un revisore che ha visto solo le immagini): niente simboli sospesi accanto alle teste delle
  figure; restano in mano ai fanti e sugli scudi dei re romagnoli. Visi (`features`, quattro espressioni), barbe,
  corone e verso delle figure cambiano da un seme all'altro. Le cornici di piacentine e trevisane non toccano né i
  valori né le figure.

Fuori: immagini proprie, mazzi oltre questi cinque, il nome del mazzo scelto dagli altri.

## Strade considerate

- **Solo colori diversi sullo stesso disegno:** poco lavoro, ma sembrerebbero napoletane ridipinte.
- **Quaranta disegni nuovi per mazzo, senza niente in comune:** molto più lavoro e peso, per differenze che a 66 px non si
  vedono.
- **Semi, assi, figure, colori e dorso propri, con le parti minute in comune (scelta).** Volti, mani e disposizione dei
  semi si riusano.

## Come è fatto

- `settings.ts` ha l'elenco `CARD_SKINS` (id e nome), senza disegni, perché sta nel pacchetto principale; `carte/skin.ts`
  aggiunge a ogni id l'aspetto. L'id delle napoletane resta `gioco`: è già salvato sui telefoni.
- `CardSkin.art` ha due funzioni: `face(seme, valore, colori)` e `back(colori)`. Un file per mazzo in `carte/art/`.
- `saveCardSkin` rilegge le impostazioni prima di scrivere: la pagina di chi guarda non deve toccare le altre.
- `components/DeckPicker.tsx` si scarica solo quando si apre: con il nostro mazzo non arriva niente delle carte.

## Prove

Test sui 40 disegni diversi per mazzo, sui mazzi diversi tra loro, sull'elenco e sul salvataggio; nel browser la scelta
dai due telefoni, a mano in corso e dopo la ricarica. Screenshot di tutte le carte e delle due schermate.
