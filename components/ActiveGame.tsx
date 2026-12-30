import React, { lazy, Suspense, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useStore } from 'zustand';
import { Undo2, Menu } from 'lucide-react';
import { GameState, SavedGame } from '../types';
import { isAllInAllowed, nextChallengerId, seatedPlayers } from '../gameState';
import { createGameStore } from '../gameStore';
import { computeBalances, formatAmountInput, parseAmount } from '../balances';
import { computeStats, matchEnd } from '../stats';
import { useEnding } from './useEnding';
import { CARD_SKINS, useSettings } from '../settings';
import { haptic } from '../haptics';
import { isMotionReduced, type CoinPlateHandle } from '../tavolo/CoinPlate';
import { PlateDirector } from '../tavolo/plateDirector';
import { useWakeLock } from '../tavolo/useWakeLock';
import { betValue, isPlayable, isWholePot, maximumBet } from '../tavolo/bet';
import { playFanfare } from '../tavolo/fanfare';
import { Button } from './Button';
import { revealCard, celebrateCard } from './PlayerStrip';
import { PlayTable } from './PlayTable';
import { FreeBank } from './FreeBank';
import { HandControls, type BetMode } from './HandControls';
import { HistoryPanel } from './HistoryPanel';
import { SeatChanges } from './SeatChanges';
import { ExitSummary, Standings } from './ExitSummary';
import { GameMenu, MenuItem } from './GameMenu';
import { VoidDialog } from './VoidDialog';
import { DeckCount } from './DeckCount';
import { SharePanelBoundary } from './SharePanelBoundary';
import { WhoAmI } from './WhoAmI';
// Only the dealer who opens the share panel downloads it
const SharePanel = lazy(() => import('./SharePanel').then(m => ({ default: m.SharePanel })));
// The app's own cards, with their drawings: only for a game that uses them
const CardTable = lazy(() => import('./CardTable'));
const DeckPicker = lazy(() => import('./DeckPicker'));
import { CardsBoundary } from './CardsBoundary';
import { isHandOpen } from '../carte/hand';
import { points } from '../carte/score';
import { cardChallengerId, dealTurn, whoDecides, type PickedSeat } from '../carte/turn';
import type { MoveKind } from '../sync/cardMove';
import { useSharing } from '../sync/useSharing';
import { turnKey } from '../sync/proposal';
import { holdsAmount, proposalFill, type Fill } from '../sync/proposalFill';
import type { AcceptedBet } from '../sync/proposalDesk';
import { giroText } from '../sync/giroText';
import type { ViewBetChange } from '../sync/snapshot';
import { loadHostedRoom, loadMe, saveMe } from '../sync/room';
import { useChimeUnlock, useTurnChime } from '../sync/useTurnChime';

interface ActiveGameProps {
  initialGame: SavedGame;
  onExit: () => void;
}

// After a proposal changes the amount by itself, no hand can be played for this long
const OUTCOME_LOCK_MS = 700;

// The turn's latest accepted proposal, what a proposal last wrote in the bet field, and what the
// screen is doing with it
interface Proposed {
  bet: AcceptedBet;
  filled: Fill | null;
  mode: BetMode;
  before: string; // the field as it was at «Modifica», for «Lascia com'era»
  change: ViewBetChange | null; // the field holds what «Fatto» kept instead: the proposer's phone is told
}

const NOBODY: string[] = [];

// Who should play next in this giro (none when no round is active)
const proposeChallenger = (state: GameState) =>
  state.roundActive
    ? nextChallengerId(seatedPlayers(state.players), state.currentDealerId, state.playersPlayedThisRound, null)
    : '';

// The system's reduced-motion preference, read once per mount and kept up to date if it changes
// while the app is open (unlike calling matchMedia on every render).
const useSystemReducesMotion = () => {
  const [reduces, setReduces] = useState(
    () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduces(query.matches);
    setReduces(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduces;
};

// State that handlers and the proposal desk also read between a change and the next render: the ref
// holds the new value as soon as it is set. A proposal and the dealer's tap can both fall in there.
function useLiveState<T>(initial: T | (() => T)) {
  const [value, setValue] = useState(initial);
  const ref = useRef(value);
  const set = useCallback((next: T) => {
    ref.current = next;
    setValue(next);
  }, []);
  return [value, set, ref] as const;
}

export const ActiveGame: React.FC<ActiveGameProps> = ({ initialGame, onExit }) => {
  // The rules, the undo history and the autosave live in the per-game store
  const [store] = useState(() => createGameStore(initialGame));
  const gameState = useStore(store, s => s.state);
  const history = useStore(store, s => s.history);
  const cards = useStore(store, s => s.cards); // null with a real deck, for the whole game
  const [settings, updateSettings] = useSettings();
  const [toast, setToast] = useState<string | null>(null);
  const [betAmount, setBetAmount, betRef] = useLiveState('');
  const [chosenChallengerId, setSelectedChallengerId, chosenRef] = useLiveState(() => proposeChallenger(initialGame.state));
  // With the app's cards who plays comes from the hand itself, which also the other phones move on: this
  // screen only adds the seat tapped for the next one
  const [picked, setPicked, pickedRef] = useLiveState<PickedSeat | null>(null);
  const selectedChallengerId = cards ? cardChallengerId(gameState, cards, picked) : chosenChallengerId;
  const challengerNow = () => {
    const now = store.getState();
    return now.cards ? cardChallengerId(now.state, now.cards, pickedRef.current) : chosenRef.current;
  };
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showStandings, setShowStandings] = useState(false);
  const [showSeats, setShowSeats] = useState(false);
  const [showFreeBank, setShowFreeBank] = useState(false);
  const [voiding, setVoiding] = useState<string | null>(null); // the hand «Annulla» was asked about
  // The cards need the other people's phones: with some, the game starts from the consent to share
  const [showShare, setShowShare] = useState(
    () => !!initialGame.cards && loadHostedRoom() === null && !seatedPlayers(initialGame.state.players).every(p => p.bot || p.id === loadMe()),
  );
  const [showWho, setShowWho] = useState(false);
  const [showDecks, setShowDecks] = useState(false);
  // The player this phone belongs to, if it is not only the table
  const [meId, setMeId] = useState(() => loadMe());
  const chooseMe = (id: string | null) => {
    saveMe(id);
    setMeId(id);
  };
  // The accepted proposal, for as long as its turn lasts
  const [proposed, setProposed, proposedRef] = useLiveState<Proposed | null>(null);
  // Each proposal that changes the amount takes the next number, and the outcome buttons wait until the
  // newest one is released. Numbers only grow, so a late timer can't free the buttons of a newer one.
  const [lock, setLock] = useState(0);
  const [released, setReleased] = useState(0);
  const locked = lock > released;

  const centsOf = (bet: string) => Math.round(betValue(bet) * 100);
  const fanfare = () => { if (settings.sound) playFanfare(); };
  // Every change made to the bet goes through here: the whole pot is greeted, however it was put together
  const putBet = (bet: string) => {
    const cents = centsOf(bet);
    if (cents !== centsOf(betRef.current) && isWholePot(cents, store.getState().state.pot)) fanfare();
    setBetAmount(bet);
  };
  const writeProposed = (bet: AcceptedBet, at: number): Fill => {
    putBet(formatAmountInput(bet.amountCents / 100));
    setErrorMsg(null);
    return { turn: bet.turn, amountCents: bet.amountCents, at };
  };
  // The proposals are judged between renders, against the challenger last chosen
  const most = maximumBet(gameState.ante, gameState.pot, isAllInAllowed(gameState));
  const directorRef = useRef<PlateDirector | null>(null); // what moves the coins; the other phones show the same pieces
  const sharing = useSharing(gameState, selectedChallengerId, {
    betCents: !cards && isPlayable(betValue(betAmount), gameState.ante, gameState.pot, most) ? centsOf(betAmount) : null,
    betChange: proposed?.change ?? null,
    coins: () => directorRef.current?.pieces ?? null,
    cards: cards ? { store, challengerId: challengerNow } : undefined,
    own: meId,
    onTurnedAway: id => {
      chooseMe(null);
      setToast(`${store.getState().state.players.find(p => p.id === id)?.name} è già su un altro telefono.`);
    },
    table: {
    current: () => ({ state: store.getState().state, challengerId: challengerNow() }),
    // A proposal only fills the bet field (or offers to): the hand is played by the dealer
    onAccepted: bet => {
      const at = Date.now();
      const current = proposedRef.current?.bet.turn === bet.turn ? proposedRef.current : null;
      let filled = current?.filled ?? null;
      let mode = current?.mode ?? 'pad';
      let change = current?.change ?? null;
      if (proposalFill(betRef.current, bet, filled, at, mode === 'editing') === 'fill') {
        filled = writeProposed(bet, at);
        mode = 'settled'; // the bet is there: the keys are in the way
        change = null;
        setLock(n => n + 1);
      }
      setProposed({ bet, filled, mode, before: current?.before ?? '', change });
      haptic(20, settings.sound);
    },
    },
  });
  // "Usa": the dealer's own tap, so nothing is locked. It writes the amount that was on screen.
  const takeProposed = (shown: AcceptedBet) => {
    const latest = proposedRef.current;
    if (latest) setProposed({ ...latest, filled: writeProposed(shown, Date.now()), mode: 'settled', change: null });
  };
  const editBet = () => {
    const latest = proposedRef.current;
    if (latest) setProposed({ ...latest, mode: 'editing', before: betRef.current });
  };
  const finishEdit = () => {
    const latest = proposedRef.current;
    if (!latest) return;
    const { playerId, amountCents: proposedCents } = latest.bet;
    const amountCents = Math.round(parseAmount(betRef.current) * 100);
    const change = amountCents === proposedCents ? null : { playerId, proposedCents, amountCents };
    setProposed({ ...latest, mode: 'settled', change });
  };
  const cancelEdit = () => {
    const latest = proposedRef.current;
    if (!latest) return;
    setBetAmount(latest.before);
    setErrorMsg(null);
    setProposed({ ...latest, mode: 'settled' });
  };
  // Dropped, not just hidden, at the first change of turn: an undo brings the same turn key back, and
  // the old notice must not come back with it
  if (proposed && proposed.bet.turn !== turnKey(gameState, selectedChallengerId)) setProposed(null);

  // Every other player is the app's: the hand is played here, with no phones and no network
  const alone = !!cards && seatedPlayers(gameState.players).every(p => p.bot || p.id === meId);
  const playHere = (playerId: string, kind: MoveKind, amountCents = 0) => {
    const now = store.getState();
    if (kind === 'deal') return now.dealCards(challengerNow());
    return now.playCard(playerId, kind === 'bet' ? { kind, cents: amountCents } : { kind });
  };

  useWakeLock(true);

  const me = seatedPlayers(gameState.players).find(p => p.id === meId) ?? null;
  const mine = !!me && gameState.roundActive && selectedChallengerId === me.id;
  const handOpen = !!cards && isHandOpen(cards);
  // The turn that rings: with the app's cards one is up only once they are dealt, the dealer too
  const cardTurn = cards?.hand && me && whoDecides(cards.hand) === me.id ? `${cards.hand.id}:${cards.hand.phase === 'dealer'}` : null;
  const shown = cards?.hand;
  const myDeal = alone || !cards ? null : dealTurn(
    { roundActive: gameState.roundActive, dealerId: gameState.currentDealerId, giro: gameState.gameRound, anyPlayed: gameState.playersPlayedThisRound.length > 0 },
    shown ? { id: shown.id, phase: shown.phase, dealerId: shown.dealerId, challengerPoints: points(shown.challenger) } : null,
    me?.id ?? null,
  );
  const stats = useMemo(() => computeStats(gameState), [gameState]);
  const end = useMemo(() => matchEnd(gameState, stats), [gameState, stats]);
  // With a real deck the bank itself rings, when it passes
  const myBank = !!me && !gameState.roundActive && gameState.logs.length > 0 && gameState.currentDealerId === me.id && end === null;
  useChimeUnlock(settings.sound);
  useTurnChime(cards ? cardTurn ?? myDeal : mine ? turnKey(gameState, selectedChallengerId) : myBank ? 'bank' : null, settings.sound);

  // «Partita finita», once: over the last hand after a while, or in the place of the antes of who is quicker
  const endDue = useEnding(end);
  const [endAsked, setEndAsked] = useState<string | null>(null);
  const [endTold, setEndTold] = useState<string | null>(null);

  useEffect(() => {
    if (!lock) return;
    const t = setTimeout(() => setReleased(lock), OUTCOME_LOCK_MS);
    return () => clearTimeout(t);
  }, [lock]);

  // The plate and the players' seats, for the coin flights
  const plateRef = useRef<CoinPlateHandle>(null);
  // The WebGPU table is on screen: only then is there a light to choose
  const [lit, setLit] = useState(false);
  const seats = useRef(new Map<string, HTMLElement>()).current;
  const motionRef = useRef(settings.motion);
  motionRef.current = settings.motion;
  const cardRef = (id: string, el: HTMLElement | null) => {
    if (el) seats.set(id, el); else seats.delete(id);
  };

  useEffect(() => {
    const plate = plateRef.current;
    if (!plate) return;
    const reduced = () => isMotionReduced(motionRef.current);
    const director = new PlateDirector(plate, {
      cardFor: id => seats.get(id) ?? null,
      reveal: id => revealCard(seats.get(id), reduced()),
      celebrate: (id, cents) => celebrateCard(seats.get(id), cents, reduced()),
    });
    director.start(store.getState().state);
    directorRef.current = director;
    const unsubscribe = store.subscribe(s => director.update(s.state));
    return () => { directorRef.current = null; unsubscribe(); director.dispose(); };
  }, [store, seats]);

  // With the app's cards the bet is made with the first move, on any phone: this one plays the fanfare for all
  const fanfareRef = useRef(fanfare);
  fanfareRef.current = fanfare;
  useEffect(() => store.subscribe((now, before) => {
    const hand = now.cards?.hand;
    const was = before.cards?.hand;
    if (hand?.betCents && was?.id === hand.id && was.betCents === null && isWholePot(hand.betCents, before.state.pot)) fanfareRef.current();
  }), [store]);

  // Hide the message after a few seconds
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // The menu closes with the item that was tapped, and gives the focus back to its button: so does what opens now
  const openFromMenu = (show: (open: boolean) => void) => {
    setShowMenu(false);
    show(true);
  };

  const handleUndo = () => {
    const message = store.getState().undo();
    if (message === null) return;
    setToast(message);
    setBetAmount('');
    setErrorMsg(null);
    setSelectedChallengerId(proposeChallenger(store.getState().state));
  };

  const handleBetChange = (val: string) => {
    putBet(val);
    setErrorMsg(null);
  };

  const chooseChallenger = (id: string) => {
    const { cards } = store.getState();
    if (cards) {
      setPicked({ step: cards.step, id });
      return;
    }
    // An amount proposed by one player doesn't stay in the field for another
    const current = proposedRef.current;
    const fromProposal =
      !!current && (current.mode !== 'pad' || [current.bet, current.filled].some(p => p && holdsAmount(betRef.current, p.amountCents)));
    if (fromProposal && id !== chosenRef.current) {
      setBetAmount('');
      setErrorMsg(null);
    }
    setSelectedChallengerId(id);
  };

  // The same player gets the new cards, also one chosen out of turn
  const voidHand = () => {
    const id = challengerNow();
    if (store.getState().voidHand()) setPicked({ step: store.getState().cards!.step, id });
  };

  const startRound = () => {
    if (end !== null && endTold !== end) {
      setEndAsked(end);
      return;
    }
    setSelectedChallengerId(store.getState().collectAntes());
  };

  const handleTransaction = (winner: 'player' | 'dealer') => {
    const result = store.getState().playHand(selectedChallengerId, parseAmount(betAmount), winner);
    if (!result.ok) {
      if (result.error) setErrorMsg(result.error);
      return;
    }
    // Auto-select next player ('' after a sbancato)
    setSelectedChallengerId(result.nextChallengerId);
    setBetAmount('');
    setErrorMsg(null);
  };

  const freeBank = (callerId: string, winner: 'player' | 'dealer') => {
    setShowFreeBank(false);
    if (!store.getState().freeBank(callerId, winner)) return;
    setErrorMsg(null);
    if (winner === 'dealer') {
      // The turn is as it was, with the bet already on the keys
      setToast("Rimescolate e mostrate l'ultima carta");
      return;
    }
    fanfare();
    setSelectedChallengerId('');
    setBetAmount('');
  };

  const closeBank = () => {
    const before = store.getState().state;
    store.getState().closeBank();
    if (store.getState().state === before) return;
    setSelectedChallengerId('');
    setBetAmount('');
    setErrorMsg(null);
  };

  const reducesMotion = useSystemReducesMotion();
  const balances = useMemo(
    () => computeBalances(gameState.players.map(p => p.id), gameState.logs),
    [gameState.players, gameState.logs],
  );
  const animated = settings.motion === 'full' || (settings.motion === 'auto' && !reducesMotion);
  const showMotionNotice = settings.motion === 'auto' && !settings.motionNoticeDismissed && reducesMotion;
  const evening = { players: gameState.players, balances, pot: gameState.pot, stats, rules: gameState.rules };
  const panelOpen = showMenu || showStandings || showSeats || showShare || showWho || showDecks || showHistory || showFreeBank || showExitConfirm;
  const barButton = 'min-h-[44px] w-24 rounded-xl px-2.5 inline-flex items-center gap-1.5 text-body font-semibold text-white disabled:opacity-45 max-[359px]:w-auto max-[359px]:min-w-[44px]';

  return (
    <div data-light={lit ? settings.light : undefined} className="game-root font-sans text-felt-text min-h-[100dvh] flex flex-col px-4">
      <div className="-mx-2.5 flex min-h-[48px] items-center justify-between">
        <button type="button" onClick={() => setShowMenu(true)} aria-label="Menu" aria-haspopup="dialog" className={barButton}>
          <Menu size={24} strokeWidth={1.8} />
        </button>
        <div className="min-w-0 text-center leading-tight whitespace-nowrap" data-cards-move={animated || undefined}>
          <p className="text-lead font-bold text-white">{giroText(gameState.gameRound, gameState.rules.giriPerDealer)}</p>
          {cards && <p className="text-note text-felt-soft"><DeckCount left={cards.deck.length}>{cards.deck.length === 1 ? '1 carta' : `${cards.deck.length} carte`} nel mazzo</DeckCount></p>}
        </div>
        {/* While a hand is open no money has moved: what can be taken back is the hand itself */}
        <button
          type="button"
          onClick={handOpen ? () => setVoiding(cards.hand!.id) : handleUndo}
          disabled={!handOpen && history.length === 0}
          className={`${barButton} justify-end`}
          title={handOpen ? 'Annulla questa mano' : "Annulla l'ultima mossa"}
          aria-label={handOpen ? 'Annulla questa mano' : "Annulla l'ultima mossa"}
        >
          <Undo2 size={20} strokeWidth={1.8} /> <span className="max-[359px]:hidden">Annulla</span>
        </button>
      </div>

      {showMotionNotice && (
        <div className="relative z-10 mt-2 rounded-xl bg-black/30 p-3 text-sm text-felt-text">
          Il sistema chiede animazioni ridotte: le monete compaiono già nel piatto senza volare.
          <div className="-mx-3 -mb-2 flex flex-wrap">
            <Button variant="quiet" onClick={() => updateSettings({ motion: 'full' })}>
              Mostra le animazioni comunque
            </Button>
            <Button variant="quiet" onClick={() => updateSettings({ motionNoticeDismissed: true })}>
              Va bene così
            </Button>
          </div>
        </div>
      )}

      <div className="game-layout">
        {/* Left (or only) column: the table. No ancestor of the plate may create a stacking context
            (transform, opacity, filter, z-index): the pot total is in the plate's own layer (z 6)
            and must stay above the coins' canvas (z 5). */}
        <div className="play-area flex flex-col min-w-0">
          <PlayTable
            players={seatedPlayers(gameState.players)}
            dealerId={gameState.currentDealerId}
            challengerId={selectedChallengerId}
            meId={meId}
            asYou={alone}
            alone={alone}
            balances={balances}
            played={gameState.playersPlayedThisRound}
            picking={gameState.roundActive}
            fixed={handOpen}
            onPick={id => { haptic(6, settings.sound); chooseChallenger(id); }}
            cardRef={cardRef}
            plate={plateRef}
            sound={settings.sound}
            motion={settings.motion}
            light={settings.light}
            onGraphics={setLit}
            pot={gameState.pot}
          />
        </div>

        {cards ? (
          <CardsBoundary>
            <Suspense fallback={<div className="hand-controls card-controls" />}>
              <CardTable
                store={store}
                challengerNow={challengerNow}
                alone={alone}
                game={gameState}
                cards={cards}
                challengerId={selectedChallengerId}
                me={me}
                sharing={sharing.status}
                missing={alone ? NOBODY : sharing.missing}
                refused={sharing.refused}
                message={toast}
                skin={settings.cardSkin}
                sound={settings.sound}
                moves={animated}
                onShare={() => setShowShare(true)}
                onPlay={alone ? playHere : sharing.play}
                onSkip={id => { store.getState().skipPlayer(id); }}
                onCollect={startRound}
                onCloseBank={closeBank}
                onSeatChanges={() => setShowSeats(true)}
              />
            </Suspense>
          </CardsBoundary>
        ) : (
          <HandControls
            game={gameState}
            challengerId={selectedChallengerId}
            meId={me?.id ?? null}
            bet={betAmount}
            error={errorMsg}
            message={toast}
            proposal={proposed && proposed.bet}
            mode={proposed?.mode}
            onEdit={editBet}
            onEditDone={finishEdit}
            onEditCancel={cancelEdit}
            onUseProposal={
              proposed && !holdsAmount(betAmount, proposed.bet.amountCents) ? () => takeProposed(proposed.bet) : null
            }
            locked={locked}
            sound={settings.sound}
            onBet={handleBetChange}
            onCollect={startRound}
            onPlay={handleTransaction}
            onCloseBank={closeBank}
            onFreeBank={() => setShowFreeBank(true)}
            onSeatChanges={() => setShowSeats(true)}
          />
        )}
      </div>

      {showMenu && (
        <GameMenu
          sound={settings.sound}
          onSound={() => updateSettings({ sound: !settings.sound })}
          animated={animated}
          onAnimated={() => updateSettings({ motion: animated ? 'none' : 'full' })}
          light={lit ? settings.light : null}
          onLight={light => updateSettings({ light })}
          ante={gameState.ante}
          rules={gameState.rules}
          cards={!!cards}
          onEnd={() => openFromMenu(setShowExitConfirm)}
          onClose={() => setShowMenu(false)}
        >
          <MenuItem onClick={() => openFromMenu(setShowStandings)}>Classifica</MenuItem>
          <MenuItem onClick={() => openFromMenu(setShowHistory)}>Storico delle mani</MenuItem>
          {sharing.available && (
            <MenuItem now={sharing.viewers ? `${sharing.viewers} ${sharing.viewers === 1 ? 'telefono' : 'telefoni'}` : sharing.status === 'live' ? 'in diretta' : undefined} onClick={() => openFromMenu(setShowShare)}>
              Condividi partita
            </MenuItem>
          )}
          <MenuItem now={me?.name ?? 'nessuno'} onClick={() => openFromMenu(setShowWho)}>Io sono…</MenuItem>
          {cards && <MenuItem now={CARD_SKINS.find(s => s.id === settings.cardSkin)?.name} onClick={() => openFromMenu(setShowDecks)}>Mazzo</MenuItem>}
        </GameMenu>
      )}
      {voiding !== null && handOpen && voiding === cards.hand!.id && (
        <VoidDialog onCancel={() => setVoiding(null)} onConfirm={() => { setVoiding(null); voidHand(); }} />
      )}
      {showStandings && <Standings {...evening} onClose={() => setShowStandings(false)} />}
      {showSeats && (
        <SeatChanges
          players={gameState.players}
          balances={balances}
          bots={!!cards}
          onAdd={(name, bot) => store.getState().addPlayer(name, bot)}
          onRemove={id => store.getState().removePlayer(id)}
          onRejoin={id => store.getState().rejoinPlayer(id)}
          onClose={() => setShowSeats(false)}
        />
      )}
      {showShare && (
        <SharePanelBoundary onClose={() => setShowShare(false)}>
          <Suspense fallback={null}>
            <SharePanel
              roomId={sharing.roomId}
              status={sharing.status}
              viewers={sharing.viewers}
              cards={!!cards}
              onStart={() => { void sharing.start(); }}
              onStop={() => { void sharing.stop(); }}
              onClose={() => setShowShare(false)}
            />
          </Suspense>
        </SharePanelBoundary>
      )}
      {showWho && (
        <WhoAmI
          players={seatedPlayers(gameState.players).filter(p => !p.bot)}
          meId={me?.id ?? null}
          taken={sharing.taken}
          onChoose={id => { chooseMe(id); setShowWho(false); }}
          onClose={() => setShowWho(false)}
        />
      )}
      {showDecks && (
        <SharePanelBoundary title="Mazzo" message="Non riesco a caricare i mazzi. Controlla la connessione e ricarica la pagina: la partita è salvata." onClose={() => setShowDecks(false)}>
          <Suspense fallback={null}>
            <DeckPicker chosen={settings.cardSkin} onChoose={cardSkin => updateSettings({ cardSkin })} onClose={() => setShowDecks(false)} />
          </Suspense>
        </SharePanelBoundary>
      )}
      {showHistory && <HistoryPanel logs={gameState.logs} onClose={() => setShowHistory(false)} />}
      {end !== null && endTold !== end && (endDue || endAsked === end) && !panelOpen && (
        <ExitSummary {...evening} over onCancel={() => setEndTold(end)} onExit={onExit} />
      )}
      {showFreeBank && (
        <FreeBank
          players={seatedPlayers(gameState.players)}
          dealerId={gameState.currentDealerId}
          pot={gameState.pot}
          onDone={freeBank}
          onClose={() => setShowFreeBank(false)}
        />
      )}
      {showExitConfirm && (
        <ExitSummary
          {...evening}
          onCancel={() => setShowExitConfirm(false)}
          onExit={onExit}
        />
      )}
    </div>
  );
};
