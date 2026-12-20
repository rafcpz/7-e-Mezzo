import React, { useState, useEffect } from 'react';
import { useStore } from 'zustand';
import { ArrowRight, AlertTriangle, RotateCcw, Undo2, Check, Wallet, TrendingUp, TrendingDown, Crown, Coins, Hash } from 'lucide-react';
import { GameState, SavedGame } from '../types';
import { nextChallengerId } from '../gameState';
import { createGameStore } from '../gameStore';
import {
  toCurrency,
  isApproximatelyZero,
  computeBalances,
  rankPlayers,
  formatBalance,
  formatEuro,
  parseAmount,
  validateAmount,
} from '../balances';

// Amount for the bet field: two decimals with the Italian comma, no symbol
const plainAmount = (value: number): string => value.toFixed(2).replace('.', ',');

interface ActiveGameProps {
  initialGame: SavedGame;
  onExit: () => void;
}

export const ActiveGame: React.FC<ActiveGameProps> = ({ initialGame, onExit }) => {
  // The rules, the undo history and the autosave live in the per-game store
  const [store] = useState(() => createGameStore(initialGame));
  const gameState = useStore(store, s => s.state);
  const history = useStore(store, s => s.history);
  const [toast, setToast] = useState<string | null>(null);

  const [betAmount, setBetAmount] = useState<string>('');
  // Who should play next in this giro (none when no round is active)
  const proposeChallenger = (state: GameState) =>
    state.roundActive
      ? nextChallengerId(state.players, state.currentDealerId, state.playersPlayedThisRound, null)
      : '';
  const [selectedChallengerId, setSelectedChallengerId] = useState<string>(() => proposeChallenger(initialGame.state));
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const getCurrentDealer = () => gameState.players.find(p => p.id === gameState.currentDealerId);

  // Validate bet amount
  const handleBetChange = (val: string) => {
    setBetAmount(val);
    const invalid = validateAmount(val);
    if (invalid) {
      setErrorMsg(invalid);
      return;
    }
    const amount = parseAmount(val);
    if (!isNaN(amount) && amount > gameState.pot) {
      // Allow slight tolerance for "All In" typing
      if (!isApproximatelyZero(amount - gameState.pot)) {
        setErrorMsg("La puntata non può superare il piatto!");
      } else {
        setErrorMsg(null);
      }
    } else {
      setErrorMsg(null);
    }
  };

  const startRound = () => {
    const firstChallengerId = store.getState().collectAntes();
    setSelectedChallengerId(firstChallengerId);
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

  const dealer = getCurrentDealer();
  const balances = computeBalances(gameState.players.map(p => p.id), gameState.logs);
  const balanceColor = (value: number) =>
    isApproximatelyZero(value) ? 'text-gray-500' : value > 0 ? 'text-green-600' : 'text-red-600';
  const isAllInDisabled = gameState.gameRound === 1;
  const hasError = !!errorMsg;
  // A challenger who already played in this giro can't play again
  const canPlayHand =
    !!selectedChallengerId &&
    !gameState.playersPlayedThisRound.includes(selectedChallengerId) &&
    !!betAmount &&
    !hasError;

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto md:px-4 relative">
      {/* Header Info */}
      <div className="bg-green-900/90 text-white p-4 shadow-lg md:rounded-b-xl backdrop-blur-sm sticky top-0 z-20">
        <div className="flex justify-between items-center mb-2">
          <div className="flex items-center gap-4">
          <button 
            onClick={() => setShowExitConfirm(true)} 
            className="text-green-200 hover:text-white text-sm flex items-center gap-1 transition-colors"
          >
            <RotateCcw size={16} /> Esci
          </button>
          <button
            onClick={handleUndo}
            disabled={history.length === 0}
            className="text-green-200 hover:text-white text-sm flex items-center gap-1 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-green-200"
            title="Annulla l'ultima mossa"
          >
            <Undo2 size={16} /> Annulla
          </button>
          </div>
          
          <div className="flex gap-4 text-sm font-medium opacity-80">
             <span className="flex items-center gap-1"><Hash size={14}/> Giro Mazziere: {gameState.gameRound}</span>
             <span>Ante: {formatEuro(gameState.ante)}</span>
          </div>
        </div>
        
        <div className="flex flex-col items-center justify-center py-4">
          <h2 className="text-green-200 text-sm uppercase tracking-wider font-bold mb-1">Piatto Corrente</h2>
          <div className="text-5xl font-mono font-bold text-yellow-400 drop-shadow-lg flex items-start">
            {formatEuro(gameState.pot)}
          </div>
        </div>
      </div>

      <div className="flex-1 p-4 overflow-y-auto pb-24">
        
        {/* Game Actions Area */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Left Column: Dealer & Actions */}
          <div className="space-y-6">
            
            {/* Dealer Status */}
            <div className="bg-white rounded-xl shadow-lg p-5 border-l-4 border-yellow-500">
              <div className="flex items-center gap-4">
                <div className="bg-yellow-100 p-3 rounded-full text-yellow-600">
                  <Crown size={32} />
                </div>
                <div>
                  <p className="text-sm text-gray-500 font-bold uppercase">Mazziere (Banco)</p>
                  <p className="text-2xl font-bold text-gray-800">{dealer?.name}</p>
                </div>
              </div>
            </div>

            {/* Players & Balances */}
            <div className="bg-white rounded-xl shadow-lg p-5">
              <h3 className="font-bold text-gray-700 mb-3">Giocatori</h3>
              <ul className="divide-y divide-gray-100">
                {gameState.players.map(p => (
                  <li key={p.id} className="flex items-center justify-between py-2">
                    <span className="flex items-center gap-2 text-gray-800 font-medium min-w-0">
                      {p.id === gameState.currentDealerId && (
                        <Crown size={16} className="text-yellow-500 flex-shrink-0" />
                      )}
                      <span className="truncate">{p.name}</span>
                      {gameState.playersPlayedThisRound.includes(p.id) && (
                        <Check size={14} className="text-green-600 flex-shrink-0" aria-label="già giocato in questo giro" />
                      )}
                    </span>
                    <span className={`font-mono font-bold whitespace-nowrap ${balanceColor(balances[p.id] ?? 0)}`}>
                      {formatBalance(balances[p.id] ?? 0)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Main Action Card */}
            <div className="bg-white rounded-xl shadow-xl overflow-hidden">
              {!gameState.roundActive ? (
                <div className="p-8 text-center bg-gray-50">
                  <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Wallet size={32} />
                  </div>
                  <h3 className="text-xl font-bold text-gray-800 mb-2">Nuovo Giro</h3>
                  <p className="text-gray-600 mb-6">
                    È il turno di <strong>{dealer?.name}</strong>. Tutti i giocatori devono versare la puntata iniziale di {formatEuro(gameState.ante)}.
                  </p>
                  <button
                    onClick={startRound}
                    className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-4 rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2"
                  >
                    <Coins size={20} />
                    Raccogli Puntate ({formatEuro(toCurrency(gameState.players.length * gameState.ante))})
                  </button>
                </div>
              ) : (
                <div className="p-6">
                  <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2">
                    <TrendingUp className="text-blue-500" />
                    Gestisci Mano
                  </h3>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">Sfidante</label>
                      <select
                        value={selectedChallengerId}
                        onChange={(e) => setSelectedChallengerId(e.target.value)}
                        className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">Seleziona chi gioca contro il banco...</option>
                        {gameState.players
                          .filter(p => !p.isDealer)
                          .map(p => (
                            <option
                              key={p.id}
                              value={p.id}
                              disabled={gameState.playersPlayedThisRound.includes(p.id)}
                            >
                              {gameState.playersPlayedThisRound.includes(p.id) ? `${p.name} (✓ già giocato)` : p.name}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">Puntata Sfidante</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">€</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={betAmount}
                          onChange={(e) => handleBetChange(e.target.value)}
                          placeholder="0,00"
                          className={`w-full pl-8 p-3 bg-gray-50 border rounded-lg outline-none focus:ring-2 font-mono text-lg ${
                            errorMsg ? 'border-red-300 focus:ring-red-500' : 'border-gray-200 focus:ring-blue-500'
                          }`}
                        />
                      </div>
                      {errorMsg && (
                        <p className="text-red-500 text-xs mt-1 font-medium flex items-center gap-1">
                          <AlertTriangle size={12} /> {errorMsg}
                        </p>
                      )}
                      
                      {/* Quick Bet Buttons */}
                      <div className="flex flex-wrap gap-2 mt-2">
                        <button
                          onClick={() => handleBetChange(plainAmount(gameState.ante))}
                          disabled={gameState.pot < gameState.ante || hasError}
                          className="text-xs bg-gray-100 hover:bg-gray-200 border border-gray-200 text-gray-700 py-1.5 px-3 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Ante ({formatEuro(gameState.ante)})
                        </button>
                        <button
                          onClick={() => handleBetChange(plainAmount(Math.max(0, toCurrency(gameState.pot - gameState.ante))))}
                          disabled={gameState.pot < gameState.ante || hasError}
                          className="text-xs bg-blue-50 hover:bg-blue-100 border border-blue-100 text-blue-700 py-1.5 px-3 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Piatto - Ante ({formatEuro(Math.max(0, toCurrency(gameState.pot - gameState.ante)))})
                        </button>
                        <button
                          onClick={() => handleBetChange(plainAmount(gameState.pot))}
                          disabled={isAllInDisabled || hasError}
                          title={isAllInDisabled ? "Non disponibile al primo giro del mazziere" : "Punta tutto il piatto"}
                          className={`text-xs border py-1.5 px-3 rounded-md transition-colors font-bold ${
                            isAllInDisabled || hasError
                              ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed decoration-slice'
                              : 'bg-yellow-50 hover:bg-yellow-100 border-yellow-200 text-yellow-800'
                          }`}
                        >
                          Tutto ({formatEuro(gameState.pot)})
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <button
                        onClick={() => handleTransaction('player')}
                        disabled={!canPlayHand}
                        className="flex flex-col items-center justify-center p-4 bg-red-50 border border-red-200 rounded-xl hover:bg-red-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                      >
                        <span className="text-red-600 font-bold mb-1 group-hover:scale-105 transition-transform">Vince Sfidante</span>
                        <span className="text-xs text-red-400">Preleva dal piatto</span>
                      </button>
                      
                      <button
                        onClick={() => handleTransaction('dealer')}
                        disabled={!canPlayHand}
                        className="flex flex-col items-center justify-center p-4 bg-green-50 border border-green-200 rounded-xl hover:bg-green-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                      >
                        <span className="text-green-700 font-bold mb-1 group-hover:scale-105 transition-transform">Vince Banco</span>
                        <span className="text-xs text-green-500">Paga nel piatto</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-8 pt-6 border-t border-gray-100">
                    <button
                      onClick={closeBank}
                      disabled={hasError}
                      className={`w-full bg-gray-800 hover:bg-gray-900 text-white py-3 rounded-xl font-medium transition-colors flex items-center justify-center gap-2 ${hasError ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <ArrowRight size={18} />
                      Chiudi Banco & Passa Turno
                    </button>
                    <p className="text-xs text-center text-gray-400 mt-2">
                      Il mazziere incassa il residuo del piatto.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Transaction Log */}
          <div className="bg-white/90 rounded-xl shadow-lg flex flex-col h-[500px] overflow-hidden">
             <div className="p-4 bg-gray-50 border-b border-gray-200">
               <h3 className="font-bold text-gray-700 flex items-center gap-2">
                 <TrendingDown size={20} />
                 Storico Movimenti
               </h3>
             </div>
             <div className="flex-1 overflow-y-auto p-4 space-y-3">
               {gameState.logs.length === 0 ? (
                 <div className="text-center text-gray-400 mt-10">
                   <p>Nessun movimento registrato</p>
                 </div>
               ) : (
                 gameState.logs.map(log => (
                   <div key={log.id} className="flex items-start gap-3 p-3 bg-white border border-gray-100 rounded-lg shadow-sm">
                     <div className={`mt-1 p-1.5 rounded-full flex-shrink-0 ${
                       log.type === 'win' ? 'bg-green-100 text-green-600' :
                       log.type === 'loss' ? 'bg-red-100 text-red-600' :
                       log.type === 'ante' ? 'bg-blue-100 text-blue-600' :
                       log.type === 'info' ? 'bg-gray-100 text-gray-600' :
                       'bg-purple-100 text-purple-600'
                     }`}>
                       {log.type === 'win' && <TrendingUp size={14} />}
                       {log.type === 'loss' && <TrendingDown size={14} />}
                       {log.type === 'ante' && <Coins size={14} />}
                       {log.type === 'collect' && <Wallet size={14} />}
                       {log.type === 'info' && <Hash size={14} />}
                     </div>
                     <div className="flex-1 min-w-0">
                       <p className="text-sm text-gray-800 font-medium">{log.message}</p>
                       <p className="text-xs text-gray-400">{new Date(log.timestamp).toLocaleTimeString()}</p>
                     </div>
                     {log.amount !== undefined && (
                        <div className={`font-mono font-bold whitespace-nowrap ${
                          log.type === 'loss' ? 'text-red-600' : 'text-green-600'
                        }`}>
                          {log.type === 'loss' ? '−' : '+'}{formatEuro(Math.abs(log.amount))}
                        </div>
                     )}
                   </div>
                 ))
               )}
             </div>
          </div>
        </div>
      </div>

      {/* Undo message */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-gray-900/90 text-white text-sm px-4 py-2 rounded-full shadow-lg max-w-[90vw] text-center"
        >
          {toast}
        </div>
      )}

      {/* Exit Confirmation Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-[fade-in_0.2s_ease-out]">
            <div className="p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-4 text-center">Riepilogo della serata</h3>
              <ol className="max-h-[60vh] overflow-y-auto divide-y divide-gray-100 mb-4">
                {rankPlayers(gameState.players, balances).map((p, i) => (
                  <li key={p.id} className="flex items-center justify-between py-2 gap-3">
                    <span className="flex items-center gap-3 min-w-0 text-gray-800 font-medium">
                      <span className="text-gray-400 font-mono w-5 text-right flex-shrink-0">{i + 1}.</span>
                      <span className="truncate">{p.name}</span>
                    </span>
                    <span className={`font-mono font-bold whitespace-nowrap ${balanceColor(balances[p.id] ?? 0)}`}>
                      {formatBalance(balances[p.id] ?? 0)}
                    </span>
                  </li>
                ))}
              </ol>
              {!isApproximatelyZero(gameState.pot) && (
                <p className="flex items-center justify-between text-sm font-medium text-yellow-800 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2 mb-4">
                  <span>Ancora nel piatto</span>
                  <span className="font-mono font-bold">{formatEuro(gameState.pot)}</span>
                </p>
              )}
              <p className="flex items-start gap-2 text-gray-500 text-sm">
                <AlertTriangle size={16} className="text-red-500 flex-shrink-0 mt-0.5" />
                <span>
                Uscendo chiudi la serata: il piatto e lo storico verranno cancellati.
                </span>
              </p>
            </div>
            <div className="flex border-t border-gray-100 bg-gray-50 p-2 gap-2">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 px-4 py-2 bg-white border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 transition-colors"
              >
                Annulla
              </button>
              <button
                onClick={onExit}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors"
              >
                Esci
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};