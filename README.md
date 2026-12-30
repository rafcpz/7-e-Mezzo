<div align="center">

# 7 e Mezzo

**Il piatto, le puntate e, se manca il mazzo, anche le carte.**

[**Apri l'app →**](https://rafcpz.github.io/7-e-Mezzo/)

<img src="docs/immagini/tavolo.webp" width="900" alt="Il tavolo visto dall'alto: cinque giocatori intorno al piatto con le monete, 5,00 € in gioco e Bruno che punta 2,50 €">

</div>

Una web app per giocare a Sette e Mezzo con gli amici. Tiene i conti del piatto mentre si gioca con le carte vere,
oppure dà lei le carte e ognuno vede la propria sul suo telefono. Non serve registrarsi, si apre dal browser e, dopo la
prima visita, parte anche senza rete.

*In English: a companion app for Sette e Mezzo, a traditional Italian card game. It tracks the pot with a real deck, or
deals the cards itself, one phone per player. The coins are a physics simulation drawn with WebGPU. The interface is in
Italian.*

## Com'è nata

Doveva essere solo un gestore virtuale del piatto: chi mette quanto, chi prende, a chi tocca. La prima versione è del
31 dicembre 2025. Poi il piatto è diventato un tavolo in WebGPU, con monete e banconote che cadono, si urtano e si
accavallano, e l'app ha imparato a dare le carte, per giocare anche quando un mazzo non c'è.

L'idea, le funzioni e le regole di casa sono mie. Il codice l'ha scritto l'AI: la prima versione con Google Antigravity, tutto
il resto con [Claude Code](https://claude.com/claude-code). Prima delle funzioni più grandi c'è un documento con le
decisioni prese, in [`docs/superpowers/specs`](docs/superpowers/specs).

## Cosa fa

<div align="center">
<img src="docs/immagini/telefono-matta.webp" width="300" alt="Il telefono al centro del tavolo: le carte di Anna e di Marco, con quelle coperte viste dal dorso">
&nbsp;&nbsp;
<img src="docs/immagini/telefono-giocatore.webp" width="300" alt="Il telefono di Anna nello stesso momento: lei vede la propria carta coperta e sceglie tra Carta e Sto">

*La stessa mano sul telefono al centro del tavolo e su quello di Anna, l'unica a vedere la propria carta coperta.*
</div>

**Tre modi di giocare**

- **Ho un mazzo di carte:** si gioca con le carte vere, l'app tiene piatto, puntate, saldi e turni.
- **Uso le carte in app:** un telefono sta al centro e dà le carte, gli altri le ricevono sul proprio.
- **Gioco da solo:** contro giocatori mossi dall'app, ognuno con un carattere segreto. Decidono guardando solo il tavolo
  e la propria carta: non possono barare.

**Al tavolo**

- La partita si condivide con un link o un QR code: ognuno segue saldo e piatto e punta dal suo telefono.
- Le regole di casa si scelgono all'inizio: imposta, giri per matta, «Banco!» al primo giro, 4 che si bruciano.
- Cinque mazzi regionali disegnati apposta: napoletane, romagnole, piacentine, siciliane e trevisane.
- Si annulla l'ultima mossa, si riprende una partita interrotta, si entra e si esce tra un banco e l'altro.
- A fine serata: classifica, sbancati e vincita più grande.

## Com'è fatta

React 19, TypeScript, Vite, Tailwind 4 e Zustand; Firebase Realtime Database per la condivisione. È un sito statico su
GitHub Pages, senza un server proprio.

- **Il piatto.** La fisica di monete e banconote è scritta da zero e il tavolo è disegnato in WebGPU, con shader WGSL per
  ombre, occlusione ambientale e riflessi. Dove WebGPU non c'è, resta un disegno 2D. Monete, banconote e carte sono
  disegnate dal codice, senza immagini.
- **Le carte coperte.** Il mazzo sta nel telefono al centro, che manda ogni carta coperta solo al telefono del suo
  giocatore: le regole di accesso del database non la fanno leggere agli altri, e non passa mai nei dati che vedono tutti.
- **I soldi.** I saldi non sono salvati: si ricalcolano dai movimenti di ogni mano, e la somma dei saldi più il piatto fa
  sempre zero. Animazioni e rete non possono cambiare i conti.
- **Le prove.** Test unitari con Vitest, test nel browser con Playwright (anche con più telefoni insieme) e test delle
  regole del database sugli emulatori di Firebase.

L'architettura completa è in [`CLAUDE.md`](CLAUDE.md).

## Privacy

Senza condivisione la partita resta sul telefono. Se la si condivide, nomi, saldi e carte passano da Google Firebase:
l'app lo dice e chiede conferma prima. Chi ha il link può vedere la partita e puntare. Con «Chiudi la serata» i dati condivisi
vengono cancellati.

## Per chi sviluppa

Serve Node.js 22.12 o successivo.

```bash
npm ci
npm run dev
```

| Comando | Cosa fa |
| --- | --- |
| `npm test` | test unitari |
| `npm run test:e2e` | test nel browser (la prima volta: `npx playwright install chromium`) |
| `npm run test:rules` | regole del database sugli emulatori (serve il JDK 25 o successivo) |
| `npm run build` | controllo dei tipi e build in `dist/` |

Ogni push su `main` pubblica il sito con [`deploy.yml`](.github/workflows/deploy.yml). L'app sta sotto `/7-e-Mezzo/`:
se il repository cambia nome, va cambiato `base` in `vite.config.ts`. Per usare un proprio progetto Firebase c'è
[`firebase/SETUP.md`](firebase/SETUP.md). Il sito è pubblico: niente chiavi segrete nella build.
