# Il tavolo fotorealistico

Stato: da approvare. L'aspetto è stato approvato dall'utente il 22 dicembre 2026 su una prova da buttare, fuori dal
repository: [pagina privata](https://claude.ai/artifact/1NjXJLVELzKBY9ABpRgwZf), file `index.html`, `main.js`, `scene.js`,
`art.js`, `shaders.js`. È il riferimento per aspetto e valori; il suo codice si riscrive, non si copia com'è.

## Perché

L'utente vuole un tavolo più fotorealistico. Oggi ogni pezzo ha ombre e riflessi dipinti per conto suo; in una foto la
luce è una sola e tocca tutto allo stesso modo.

## Obiettivi

1. Sul telefono del banco **tutto il tavolo è disegnato in WebGPU**, con shader nostri in `shaders.js`: panno, legno,
   piatto, monete e banconote. Pipeline di rendering e di calcolo, shadow map, HDR e TAA.
2. **Due luci**, scelte dal menu: lampada alogena al centro (attiva la prima volta) e luce diffusa.
3. **Panno del tavolo uguale allo sfondo** dell'app: stessa texture (`public/textures/felt-grain-4x.png`).
4. **Pesi reali** delle monete negli urti.
5. Le **banconote non si attraversano**, né tra loro né con il piatto o le monete, ferme o in volo: in arrivo, a raffica,
   con una puntata mista (5,50 € lancia insieme una banconota e una moneta), chiudendo il banco e in una vincita parziale.
6. Dove WebGPU manca o si rompe, **resta il disegno di oggi**.

## Non obiettivi

- Nessun cambio a regole, dati della partita, condivisione, suoni. La pagina di chi partecipa non carica niente di nuovo.
- Nessuna libreria grafica e nessuna foto. Nessuna vista inclinata.
- Le monete sui tasti della puntata restano quelle di oggi.
- I motivi di monete e banconote restano inventati: non si riproducono i coni né le banconote vere.

Sarebbe un fallimento, anche con una bella grafica: aspettare il tavolo per giocare, nomi o totale meno leggibili,
un telefono che scalda a tavolo fermo.

## Approcci considerati

- **Tutto il tavolo in WebGPU (scelto).** Una sola luce su tutto. È il lavoro più lungo.
- **Solo piatto e monete.** Più leggero, ma un piatto quasi fotografico su un tavolo disegnato sembra incollato.
- Scartati: librerie 3D (gli shader devono essere nostri) e foto dei pezzi (luci e ombre fisse mentre girano).

## Che cosa si vede

- Vista dall'alto con leggera prospettiva (camera a 7,2 raggi di piatto). Posti e piatto dove li mette `tableLayout`.
- Nomi, saldi, etichetta «tu» e totale restano HTML, sopra al disegno. I pezzi in volo passano **sotto** i nomi (oggi sopra).
- Le monete si appoggiano una sull'altra; le banconote si piegano su ciò che hanno sotto.
- Menu, gruppo «Luce del tavolo»: «Lampada alogena» e «Luce diffusa», fatto come il gruppo delle animazioni. Il cambio è
  immediato. Il gruppo non c'è quando si usa il disegno di oggi. Con l'alogena posti, totale e comandi si scaldano appena.

## La luce

| | Alogena | Diffusa |
|---|---|---|
| Temperatura | 3000 K | 4000 K |
| Colore × intensità (lineare) | 2,47 · 1,81 · 1,15 | 2,92 · 2,41 · 1,98 |
| Forma | lampada appesa, 4,1 raggi sopra il centro | lampada larga, dall'alto a sinistra |
| Ombre | verso l'esterno, nette | tutte in basso a destra, morbide |

Regola del colore: colore sRGB lineare del corpo nero elevato a 0,4 (l'occhio si adatta in parte), poi portato alla
luminosità voluta. **I Kelvin non compaiono nell'interfaccia:** richiesta dell'utente.

## Come

- **Un canvas solo, grande quanto lo schermo,** dietro ai contenuti: disegna anche il panno intorno al tavolo, così non
  c'è una giuntura con lo sfondo e con l'alogena il buio copre tutta la schermata. Segue lo scorrimento come fa oggi la
  tela delle monete.
- **`CoinPlateHandle` non cambia** (`throwIn`, `takeOut`, `clear`, `sync`): `plateDirector.ts` non sa chi disegna.
  `CoinWorld` resta l'unica fisica; il disegno la legge e non la modifica.
- **Passaggi:** ambiente sfocato (compute, una volta per luce) → shadow map 2048 → profondità, normali, velocità →
  occlusione (compute) → colore HDR → TAA (compute) → bagliore (compute) → schermo.
- **Riposo:** a tavolo fermo il TAA fa la media di 48 fotogrammi, poi il ciclo si ferma del tutto.
- **`shaders.js`** è JavaScript, come chiesto, con un `shaders.d.ts` accanto. Il resto è TypeScript. Tutto si scarica con
  un `import()` separato, solo nella schermata di gioco.
- **Avvio:** si gioca subito con il disegno di oggi; quello nuovo entra in dissolvenza quando è pronto. La preparazione
  non deve bloccare i tocchi.
- **Riserva:** niente `navigator.gpu`, adattatore o device, oppure un errore negli shader: resta il disegno di oggi. Se
  il device si perde (telefono in tasca) si riprova una volta, poi disegno di oggi fino alla ricarica. Il piatto mostra
  sempre il totale giusto.
- **Animazioni ridotte:** nessun volo, come oggi; il tavolo è comunque quello nuovo.
- **Impostazioni:** `light: 'alogena' | 'diffusa'` in `settings.ts`; se manca o non è valida vale `alogena`, senza perdere
  le altre impostazioni.

### Appoggi

- **Moneta:** il piano d'appoggio che tiene il centro più in basso, sopra i pezzi che copre.
- **Banconota:** foglio di 25 × 13 punti che si adagia sul sostegno. Se un punto finirebbe sotto qualcosa, si alza tutta.
- **Ordine in volo:** chi atterra prima sta sotto, monete e banconote insieme; chi sta sopra si alza quanto serve. In uscita parte prima chi sta sopra; le banconote ondeggiano
  soltanto, senza capriole.
- **Vincita parziale:** a parità di taglio si prende il pezzo più in alto; quelli sopra a un pezzo che esce si scostano
  verso l'alto. Non era nella prova: va verificato con un test.
- I pezzi non si fermano mai fuori dal piatto (regola di `coinPhysics.ts`, già vera).

### Pesi

| 2 € | 1 € | 50c | 20c | 10c | 5c | 2c | 1c |
|---|---|---|---|---|---|---|---|
| 8,50 g | 7,50 g | 7,80 g | 5,74 g | 4,10 g | 3,92 g | 3,06 g | 2,30 g |

Negli urti spinta e spostamento si dividono secondo i pesi. La caduta non cambia: non dipende dal peso. Banconote: circa
0,6 g (5 €) e 0,7 g (10 €), **stimati** da misure e carta. Non spingono le monete, come oggi. La fisica è una sola: i pesi
valgono anche nel disegno di riserva.

## Verifiche

- **Unità:** urti con pesi diversi; luce nelle impostazioni, anche salvate prima; appoggi puri: nessuna banconota sotto
  piatto o pezzi in arrivo, a raffica, con monete e banconote insieme, in chiusura e in vincita parziale; nessun pezzo fermo oltre l'orlo.
- **Browser:** il Chromium dei test di norma non ha WebGPU, quindi i test attuali coprono la riserva. Un'impostazione di
  sviluppo (`import.meta.env.DEV`) la forza dove WebGPU c'è. Un test WebGPU a parte controlla: parte senza errori, si
  ferma a riposo, cambia luce. Opzioni che funzionano: `--enable-unsafe-webgpu --enable-features=Vulkan
  --use-vulkan=swiftshader --use-angle=swiftshader --use-webgpu-adapter=swiftshader`.
- **Dispositivi:** la prova con luce diffusa andava a 60 fps su un S25 e a 144 su PC. Da provare: alogena, iPhone, un
  Android meno recente, blocco schermo e ritorno, scorrimento su schermo basso.

## Scelte della sessione (da controllare)

- Nomi del menu: «Lampada alogena» e «Luce diffusa».
- Pezzi in volo sotto i nomi.
- Se per qualche secondo di movimento si resta sotto i 45 fps, la risoluzione del disegno scende (2 → 1,5 → 1); gli
  effetti restano.
- Le monete sui tasti restano quelle di oggi.

## Lasciato a chi costruisce

Divisione dei file, costruzione delle forme, numero di campioni, durata della dissolvenza. A fine lavoro si aggiornano
`CLAUDE.md`, `AGENTS.md` e le prove su telefono in `docs/todo.md`.
