import React, { useState, useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import { Undo2, Volume2, VolumeX, Menu, RotateCcw } from 'lucide-react';
import { GameState, SavedGame } from '../types';
import { nextChallengerId } from '../gameState';
import { createGameStore } from '../gameStore';
import { computeBalances, formatEuro, isApproximatelyZero, parseAmount, validateAmount } from '../balances';
import { useSettings } from '../settings';
import CoinPlate, { systemReducesMotion, type CoinPlateHandle } from '../tavolo/CoinPlate';
import { PlateDirector } from '../tavolo/plateDirector';
import { useWakeLock } from '../tavolo/useWakeLock';
import { PlayerStrip, revealCard, celebrateCard } from './PlayerStrip';
import { HandControls } from './HandControls';
import { HistoryPanel } from './HistoryPanel';
import { ExitSummary } from './ExitSummary';

interface ActiveGameProps {
  initialGame: SavedGame;
  onExit: () => void;
}

// Who should play next in this giro (none when no round is active)
const proposeChallenger = (state: GameState) =>
  state.roundActive
    ? nextChallengerId(state.players, state.currentDealerId, state.playersPlayedThisRound, null)
    : '';

export const ActiveGame: React.FC<ActiveGameProps> = ({ initialGame, onExit }) => {
  // The rules, the undo history and the autosave live in the per-game store
  const [store] = useState(() => createGameStore(initialGame));
  const gameState = useStore(store, s => s.state);
  const history = useStore(store, s => s.history);
  const [settings, updateSettings] = useSettings();
  const [toast, setToast] = useState<string | null>(null);
  const [betAmount, setBetAmount] = useState('');
  const [selectedChallengerId, setSelectedChallengerId] = useState(() => proposeChallenger(initialGame.state));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  useWakeLock(true);

  // The plate and the players' cards, for the coin flights
  const plateRef = useRef<CoinPlateHandle>(null);
  const cards = useRef(new Map<string, HTMLElement>()).current;
  const motionRef = useRef(settings.motion);
  motionRef.current = settings.motion;
  const cardRef = (id: string, el: HTMLElement | null) => {
    if (el) cards.set(id, el); else cards.delete(id);
  };

  useEffect(() => {
    const plate = plateRef.current;
    if (!plate) return;
    const reduced = () => motionRef.current === 'auto' && systemReducesMotion();
    const director = new PlateDirector(plate, {
      cardFor: id => cards.get(id) ?? null,
      reveal: id => revealCard(cards.get(id), reduced()),
      celebrate: (id, cents) => celebrateCard(cards.get(id), cents, reduced()),
    });
    director.start(store.getState().state);
    const unsubscribe = store.subscribe(s => director.update(s.state));
    return () => { unsubscribe(); director.dispose(); };
  }, [store, cards]);

  // Hide the undo message after a few seconds
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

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
    const invalid = validateAmount(val);
    if (invalid) {
      setErrorMsg(invalid);
      return;
    }
    const amount = parseAmount(val);
    // Allow slight tolerance for "All In" typing
    if (!isNaN(amount) && amount > gameState.pot && !isApproximatelyZero(amount - gameState.pot)) {
      setErrorMsg('La puntata non può superare il piatto!');
    } else {
      setErrorMsg(null);
    }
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

  const dealer = gameState.players.find(p => p.id === gameState.currentDealerId);
  const balances = computeBalances(gameState.players.map(p => p.id), gameState.logs);
  const showMotionNotice = settings.motion === 'auto' && systemReducesMotion();
  const barButton = 'p-2 text-[#CFE5D6] disabled:opacity-40';

  return (
    <div className="font-sans text-[#EAF3EC] max-w-[440px] mx-auto min-h-screen flex flex-col px-4 pt-[max(12px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]">
      {/* The bar sits above the coins' canvas (z 5) */}
      <div className="relative z-20 flex items-center justify-between text-[15px]">
        <button onClick={() => setShowExitConfirm(true)} className={`${barButton} flex items-center gap-1`}>
          <RotateCcw size={16} /> Esci
        </button>
        <span className="text-sm text-[#B5D3BF]">Giro {gameState.gameRound}, ante {formatEuro(gameState.ante)}</span>
        <div className="flex items-center">
          <button
            onClick={() => updateSettings({ sound: !settings.sound })}
            aria-label={settings.sound ? 'Spegni il suono' : 'Accendi il suono'}
            aria-pressed={settings.sound}
            className={barButton}
          >
            {settings.sound ? <Volume2 size={22} /> : <VolumeX size={22} />}
          </button>
          <div className="relative">
            <button onClick={() => setShowMenu(m => !m)} aria-label="Menu" aria-expanded={showMenu} className={barButton}>
              <Menu size={22} />
            </button>
            {showMenu && (
              <div role="menu" className="absolute right-0 top-full mt-1 w-56 rounded-xl bg-felt-deep p-2 shadow-2xl ring-1 ring-white/10">
                <button
                  role="menuitem"
                  className="w-full min-h-[44px] text-left px-3 rounded-lg hover:bg-white/10"
                  onClick={() => { setShowHistory(true); setShowMenu(false); }}
                >
                  Storico
                </button>
                <div className="px-3 pt-2 pb-1 text-xs text-[#9DBFA9]">Animazioni</div>
                {([['auto', 'Come il sistema'], ['full', 'Sempre']] as const).map(([value, label]) => (
                  <button
                    key={value}
                    role="menuitemradio"
                    aria-checked={settings.motion === value}
                    className="w-full min-h-[44px] text-left px-3 rounded-lg hover:bg-white/10 flex justify-between items-center"
                    onClick={() => { updateSettings({ motion: value }); setShowMenu(false); }}
                  >
                    {label}
                    {settings.motion === value && <span className="text-gold">✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button onClick={handleUndo} disabled={history.length === 0} className={`${barButton} flex items-center gap-1`} title="Annulla l'ultima mossa">
            <Undo2 size={16} /> Annulla
          </button>
        </div>
      </div>

      {showMotionNotice && (
        <div className="relative z-20 mt-2 rounded-xl bg-black/30 p-3 text-sm text-emerald-50">
          Il sistema chiede animazioni ridotte, quindi le monete compaiono già nel piatto senza volare.
          Su Windows: Impostazioni, Accessibilità, Effetti visivi, Effetti animazione.
          <button className="block mt-2 underline font-semibold" onClick={() => updateSettings({ motion: 'full' })}>
            Mostra le animazioni comunque
          </button>
        </div>
      )}

      {/* No ancestor of the plate may create a stacking context (transform, opacity, filter, z-index):
          the pot total is in the plate's own layer (z 6) and must stay above the coins' canvas (z 5). */}
      <div className="grid place-items-center mt-2.5 mb-1">
        <CoinPlate ref={plateRef} sound={settings.sound} motion={settings.motion}>
          <div
            className="absolute left-1/2 bottom-[11%] -translate-x-1/2 whitespace-nowrap rounded-full bg-porcelain/90 px-4 py-0.5 font-display font-bold text-ink text-[clamp(32px,10vw,44px)] tracking-tight tabular-nums shadow-[0_0_14px_8px_rgba(248,248,245,.85)]"
            style={{ textShadow: '0 0 2px #fff, 0 0 10px #fff' }}
          >
            {formatEuro(gameState.pot)}
          </div>
        </CoinPlate>
      </div>
      <p className="text-center text-[15px] text-[#CFE5D6]">
        Banco: <strong className="font-display font-medium text-[22px] text-white ml-1">{dealer?.name}</strong>
      </p>

      <PlayerStrip
        players={gameState.players}
        dealerId={gameState.currentDealerId}
        balances={balances}
        played={gameState.playersPlayedThisRound}
        cardRef={cardRef}
      />

      <HandControls
        game={gameState}
        challengerId={selectedChallengerId}
        bet={betAmount}
        error={errorMsg}
        onChallenger={setSelectedChallengerId}
        onBet={handleBetChange}
        onCollect={startRound}
        onPlay={handleTransaction}
        onCloseBank={closeBank}
      />

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[45] bg-black/80 text-white text-sm px-4 py-2 rounded-full shadow-lg max-w-[90vw] text-center">
          {toast}
        </div>
      )}
      {showHistory && <HistoryPanel logs={gameState.logs} onClose={() => setShowHistory(false)} />}
      {showExitConfirm && (
        <ExitSummary
          players={gameState.players}
          balances={balances}
          pot={gameState.pot}
          onCancel={() => setShowExitConfirm(false)}
          onExit={onExit}
        />
      )}
    </div>
  );
};
