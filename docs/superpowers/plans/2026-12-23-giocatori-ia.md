# Giocatori guidati dall'app: piano

> Si esegue nella stessa sessione (superpowers:executing-plans), un compito alla volta, test prima del codice.

**Goal:** partite intere con le carte dell'app da soli, senza rete, o a un tavolo misto con giocatori mossi dall'app.

**Architecture:** decisioni pure che ricevono solo la vista pubblica e la propria carta; un pilota sul telefono al centro le
applica con le azioni di `gameStore`; un piccolo service worker apre l'app senza rete.

**Spec:** `docs/superpowers/specs/2026-12-23-giocatori-ia-design.md`

## Vincoli

- Il carattere non arriva mai a schermo, storico, istantanea o testi per i lettori di schermo.
- Una mossa automatica vale solo sul `step` per cui era stata pensata. I soldi si muovono solo in `gameStore`.
- Regole e canale Firebase non cambiano. Nessuna dipendenza nuova. Poche modifiche nei file comuni con i mazzi regionali.

## Review Focus

- Lo sfidante ha 7 e mezzo scoperto: il banco dell'app deve chiedere carta fino in fondo, mai arrendersi stando.
- Piatto più basso dell'imposta, o non multiplo di 5 centesimi: la puntata deve restare valida.
- «Annulla» più volte di fila con il banco dell'app: non deve ridare le carte da solo.
- Persona scollegata mentre il banco è dell'app: aspetta, e si può ancora saltare.
- Un telefono con una pagina vecchia che prende il posto di un giocatore dell'app: niente carta, mosse ignorate.

## Compiti

1. **Dati e regole.** `types.ts`: `Player.bot?`, `SavedGame.bots?: Record<string, BotStyle>`. `carte/bots.ts`: `BOT_STYLES`,
   `drawStyles(players, saved, random)`, `BOT_NAMES`, `freeBotName(taken, random)`. `createGameState` accetta
   `string | { name; bot? }`. `gameStore`: `bots` nello stato del negozio, salvato; `addPlayer(name, bot?)`; l'ultima persona
   non esce. Test: salvataggio, carattere stabile, tirato di nuovo se rovinato, mai in `state`/`history`/log.
2. **Decisioni.** `carte/botPlay.ts`: `BotView`, `botView(state, cards, id)`, `decide(view, style, random): HandAction`,
   `closesBank(state, style)`. Test: soglie 9/10/12 mezzi punti, limiti di puntata, «Tutto» vietato, banco, stessa scelta al
   cambiare di mazzo e coperte altrui.
3. **Pilota.** `carte/pilot.ts`: `nextBotMove(...)`, `BotPilot { refresh, dispose, held }`. Test con orologio finto: partite
   intere, fermo in secondo piano, dopo «Annulla», persona assente, mossa superata.
4. **Rete.** `cardDesk`, `hostSync`, `snapshot` (`bot` facoltativo). Test: presente, carta mai spedita, mosse ignorate.
5. **Schermate.** `BotMark`, preparazione, «Chi entra, chi esce?», tavolo, telefono al centro, «Io sono», «Chi sei?».
6. **Senza rete.** `offline/` (plugin di Vite e service worker), registrazione in `index.tsx`, test sulla versione compilata.
7. **Prove nel browser** (`e2e/bots.spec.ts`, `e2e/offline.spec.ts`), documentazione, verifiche finali.
