# La schermata iniziale

Stato: approvata dall'utente sul bozzetto (24 dicembre 2026).

## Perché

La schermata chiedeva tutto insieme e con lo stesso peso: 24 controlli già con due giocatori, «Inizia Partita» fuori dallo
schermo del telefono, giocare da soli nascosto in una nota. Quasi tutte le scelte avevano già un valore buono.

## Cosa si vede

- **Tre modi di giocare**: «Ho un mazzo di carte», «Uso le carte in app», «Gioco da solo», con una frase su quello scelto. «Gioco da solo»
  parte con tre avversari dell'app già seduti. Per il gioco restano due mazzi (`DeckChoice`): «Gioco da solo» è le carte
  dell'app con una persona.
- **Chi gioca**: ogni riga è un campo con il nome e una ×. Le frecce compaiono con «Riordina», al posto delle ×. Il primo è
  «mazziere». Chi non ha un nome si chiama come il testo grigio del suo campo («Giocatore 1»), e lo tiene anche se cambia posto.
- **Regole in una riga** sopra il pulsante; «Cambia» le apre in un pannello. Con lo spazio per due colonne (tablet,
  computer, telefono girato) stanno aperte a destra e la riga non c'è.
- **«Inizia partita» è sempre sullo schermo**, attaccato in basso; scorre la pagina, mai l'elenco. Se non si può iniziare,
  lì sopra c'è scritto perché.
- **I nomi dell'ultima volta** sono riproposti: quelli del tavolo e quelli di «Gioco da solo», separati. Stanno solo su quel
  telefono, in `settings.lastGame`.

## Approcci

1. **Una schermata sola, con le regole riassunte (scelto)**: nessun passo in più per chi vuole solo iniziare.
2. Più passi (come giocate → chi gioca → regole): ogni passo è semplice, ma sono tre schermate ogni sera.
3. Solo il pulsante fisso e meno testo: aiuta, ma i 24 controlli restano.

## Limiti accettati

- I nomi non si trascinano più: sui telefoni si usavano già le frecce.
- Senza la matita si capisce un po' meno che il nome si cambia; i campi vuoti hanno il fondo scuro.

## Non obiettivi

Regole, soldi, carte, condivisione e la schermata «Partita in corso» non cambiano.
