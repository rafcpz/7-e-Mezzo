import React, { lazy, Suspense, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useStore } from 'zustand';
import { Undo2, Volume2, VolumeX, Menu, RotateCcw } from 'lucide-react';
import { GameState, SavedGame } from '../types';
import { isAllInAllowed, nextChallengerId, seatedPlayers } from '../gameState';
import { createGameStore } from '../gameStore';
import { computeBalances, formatAmountInput, formatEuro, parseAmount } from '../balances';
import { computeStats } from '../stats';
import { CARD_SKINS, useSettings } from '../settings';
import { haptic } from '../haptics';
import { isMotionReduced, type CoinPlateHandle } from '../tavolo/CoinPlate';
import { PlateDirector } from '../tavolo/plateDirector';
import { useWakeLock } from '../tavolo/useWakeLock';
import { betError, maximumBet } from '../tavolo/bet';
import { Button } from './Button';
import { revealCard, celebrateCard } from './PlayerStrip';
import { PlayTable } from './PlayTable';
import { HandControls, type BetMode } from './HandControls';
import { HistoryPanel } from './HistoryPanel';
import { SeatChanges } from './SeatChanges';
import { ExitSummary } from './ExitSummary';
import { SharePanelBoundary } from './SharePanelBoundary';
import { WhoAmI } from './WhoAmI';
// Only the dealer who opens the share panel downloads it
const SharePanel = lazy(() => import('./SharePanel').then(m => ({ default: m.SharePanel })));
// The app's own cards, with their drawings: only for a game that uses them
const CardTable = lazy(() => import('./CardTable'));
const DeckPicker = lazy(() => import('./DeckPicker'));
import { CardsBoundary } from './CardsBoundary';
import { isHandOpen } from '../carte/hand';
import { cardChallengerId, whoDecides, type PickedSeat } from '../carte/turn';
import type { MoveKind } from '../sync/cardMove';
import { useSharing } from '../sync/useSharing';
import { turnKey } from '../sync/proposal';
import { holdsAmount, proposalFill, type Fill } from '../sync/proposalFill';
import type { AcceptedBet } from '../sync/proposalDesk';
import { viewersText } from '../sync/viewersText';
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

const MENU_ITEMS = '[role^=menuitem]';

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
  const [showSeats, setShowSeats] = useState(false);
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

  const writeProposed = (bet: AcceptedBet, at: number): Fill => {
    setBetAmount(formatAmountInput(bet.amountCents / 100));
    setErrorMsg(null);
    return { turn: bet.turn, amountCents: bet.amountCents, at };
  };
  // The proposals are judged between renders, against the challenger last chosen
  const sharing = useSharing(gameState, selectedChallengerId, {
    betChange: proposed?.change ?? null,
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
  useChimeUnlock(settings.sound && meId !== null);
  useTurnChime(cards ? cardTurn : mine ? turnKey(gameState, selectedChallengerId) : null, settings.sound);

  useEffect(() => {
    if (!lock) return;
    const t = setTimeout(() => setReleased(lock), OUTCOME_LOCK_MS);
    return () => clearTimeout(t);
  }, [lock]);

  // The plate and the players' seats, for the coin flights
  const plateRef = useRef<CoinPlateHandle>(null);
  // The WebGPU table is on screen: only then is there a light to choose
  const [lit, setLit] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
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
    const unsubscribe = store.subscribe(s => director.update(s.state));
    return () => { unsubscribe(); director.dispose(); };
  }, [store, seats]);

  const closeMenu = () => {
    menuButton.current?.focus();
    setShowMenu(false);
  };

  // The menu opens on its first item and closes on a tap outside it or on Escape, which gives the focus back to its button
  useEffect(() => {
    if (!showMenu) return;
    menuRef.current?.querySelector<HTMLElement>(MENU_ITEMS)?.focus();
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setShowMenu(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeMenu(); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [showMenu]);

  // Hide the message after a few seconds
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // The menu goes away with the item that was tapped: closing the panel gives the focus back to its button
  const openFromMenu = (show: (open: boolean) => void) => {
    closeMenu();
    show(true);
  };

  /** The arrows go round the items of the menu. */
  const moveInMenu = (e: React.KeyboardEvent<HTMLElement>) => {
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>(MENU_ITEMS)];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); // the page and the menu would scroll
    items[(to + items.length) % items.length]?.focus();
  };

  const handleUndo = () => {
    const message = store.getState().undo();
    if (message === null) return;
    setToast(message);
    setBetAmount('');
    setErrorMsg(null);
    setSelectedChallengerId(proposeChallenger(store.getState().state));
  };

  // Validate bet amount
  const handleBetChange = (val: string) => {
    setBetAmount(val);
    setErrorMsg(betError(val, gameState.pot, maximumBet(gameState.ante, gameState.pot, isAllInAllowed(gameState))));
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
  const stats = useMemo(() => computeStats(gameState), [gameState]);
  const animated = settings.motion === 'full' || (settings.motion === 'auto' && !reducesMotion);
  const showMotionNotice = settings.motion === 'auto' && !settings.motionNoticeDismissed && reducesMotion;
  const barButton = 'rounded-xl min-w-[44px] min-h-[44px] px-1.5 inline-flex items-center justify-center gap-1 text-felt-text disabled:opacity-40';

  return (
    <div data-light={lit ? settings.light : undefined} className="game-root font-sans text-felt-text min-h-[100dvh] flex flex-col px-4">
      {/* The bar sits above the coins' canvas (z 5) and above the motion notice (z 10), so its menu is never covered */}
      <div className="relative z-30 flex items-center justify-between text-body">
        <button onClick={() => setShowExitConfirm(true)} aria-label="Esci dalla partita" className={barButton}>
          <RotateCcw size={16} /> <span className="max-[359px]:hidden">Esci</span>
        </button>
        <span className="min-w-0 flex flex-col items-center leading-tight text-sm text-felt-text whitespace-nowrap text-center px-1">
          Giro {gameState.gameRound}
          <span className="text-xs max-[359px]:hidden">imposta {formatEuro(gameState.ante)}</span>
        </span>
        <div className="flex items-center">
          <button
            onClick={() => updateSettings({ sound: !settings.sound })}
            aria-label={settings.sound ? 'Spegni il suono' : 'Accendi il suono'}
            aria-pressed={settings.sound}
            className={barButton}
          >
            {settings.sound ? <Volume2 size={22} /> : <VolumeX size={22} />}
          </button>
          <div className="relative" ref={menuRef}>
            <button ref={menuButton} onClick={() => setShowMenu(m => !m)} aria-label="Menu" aria-haspopup="menu" aria-expanded={showMenu} className={barButton}>
              <Menu size={22} />
            </button>
            {showMenu && (
              <div role="menu" onKeyDown={moveInMenu} className="absolute right-0 top-full mt-1 w-56 max-h-[calc(100dvh-64px)] overflow-y-auto rounded-xl bg-felt-deep p-2 shadow-2xl ring-1 ring-white/10">
                <button
                  role="menuitem"
                  className="w-full min-h-[44px] text-left px-3 rounded-lg hover:bg-white/10"
                  onClick={() => openFromMenu(setShowHistory)}
                >
                  Storico
                </button>
                <button
                  role="menuitem"
                  className="w-full min-h-[44px] text-left px-3 rounded-lg hover:bg-white/10 truncate"
                  onClick={() => openFromMenu(setShowWho)}
                >
                  {me ? <>Io sono <span className="text-gold-text">{me.name}</span></> : 'Io sono…'}
                </button>
                {sharing.available && (
                  <button
                    role="menuitem"
                    className="w-full min-h-[44px] text-left px-3 rounded-lg hover:bg-white/10"
                    onClick={() => openFromMenu(setShowShare)}
                  >
                    Condividi partita{sharing.status === 'live' && <span className="text-felt-faint"> · in diretta</span>}
                    {!!sharing.viewers && <span className="block text-xs text-felt-faint">{viewersText(sharing.viewers)}</span>}
                  </button>
                )}
                {cards && (
                  <button
                    role="menuitem"
                    className="w-full min-h-[44px] text-left px-3 rounded-lg hover:bg-white/10 truncate"
                    onClick={() => openFromMenu(setShowDecks)}
                  >
                    Mazzo <span className="text-gold-text">{CARD_SKINS.find(s => s.id === settings.cardSkin)?.name}</span>
                  </button>
                )}
                {/* The menu stays open, so the switch is seen to move */}
                <button
                  role="menuitemcheckbox"
                  aria-checked={animated}
                  className="w-full min-h-[44px] text-left px-3 rounded-lg hover:bg-white/10 flex justify-between items-center"
                  onClick={() => updateSettings({ motion: animated ? 'none' : 'full' })}
                >
                  Animazioni
                  <span className={`relative inline-block w-11 h-6 rounded-full transition-colors ${animated ? 'bg-gold' : 'bg-black/40'}`}>
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-porcelain transition-transform ${animated ? 'translate-x-5' : ''}`} />
                  </span>
                </button>
                {lit && (
                  <>
                    <div className="px-3 pt-2 pb-1 text-xs text-felt-faint">Luce del tavolo</div>
                    {([['alogena', 'Lampada alogena'], ['diffusa', 'Luce diffusa']] as const).map(([value, label]) => (
                      <button
                        key={value}
                        role="menuitemradio"
                        aria-checked={settings.light === value}
                        className="w-full min-h-[44px] text-left px-3 rounded-lg hover:bg-white/10 flex justify-between items-center"
                        onClick={() => { updateSettings({ light: value }); closeMenu(); }}
                      >
                        {label}
                        {settings.light === value && <span className="text-gold-text">✓</span>}
                      </button>
                    ))}
                  </>
                )}
                <div className="mt-1 border-t border-white/10 px-3 pt-2 pb-1 text-xs">
                  <div className="text-felt-faint">Regole della partita</div>
                  <p className="mt-1 text-felt-soft">Imposta {formatEuro(gameState.ante)}</p>
                  <p className="text-felt-soft">Chiamare «banco» al primo giro: {gameState.rules.allowAllInFirstGiro ? 'permesso' : 'vietato'}</p>
                  <p className="text-felt-soft">Giri per mazziere: {gameState.rules.giriPerDealer === null ? 'senza limite' : gameState.rules.giriPerDealer}</p>
                </div>
              </div>
            )}
          </div>
          <button onClick={handleUndo} disabled={history.length === 0 || handOpen} className={barButton} title="Annulla l'ultima mossa" aria-label="Annulla l'ultima mossa">
            <Undo2 size={16} /> <span className="max-[359px]:hidden">Annulla</span>
          </button>
        </div>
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
                moves={settings.motion === 'full' || (settings.motion === 'auto' && !reducesMotion)}
                onShare={() => setShowShare(true)}
                onPlay={alone ? playHere : sharing.play}
                onVoid={voidHand}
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
            bet={betAmount}
            error={errorMsg}
            message={toast}
            proposal={proposed && proposed.bet}
            mode={proposed?.mode}
            mine={mine}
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
            onSeatChanges={() => setShowSeats(true)}
          />
        )}
      </div>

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
      {showExitConfirm && (
        <ExitSummary
          players={gameState.players}
          balances={balances}
          pot={gameState.pot}
          stats={stats}
          onCancel={() => setShowExitConfirm(false)}
          onExit={onExit}
        />
      )}
    </div>
  );
};
