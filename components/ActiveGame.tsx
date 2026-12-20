import React, { useState, useEffect } from 'react';
import { ArrowRight, AlertTriangle, RotateCcw, Undo2, Check, Wallet, TrendingUp, TrendingDown, Crown, Coins, Hash } from 'lucide-react';
import { GameState, GameLog, Movement, SavedGame, HistoryEntry } from '../types';
import { pushHistory, undo, describeUndo, nextChallengerId, giroAfterHand } from '../gameState';
import { saveGame } from '../storage';
import {
  toCurrency,
  isApproximatelyZero,
  anteMovements,
  handMovements,
  collectMovements,
  computeBalances,
  rankPlayers,
  formatBalance,
  validateAmount,
} from '../balances';

interface ActiveGameProps {
  initialGame: SavedGame;
  onExit: () => void;
}

export const ActiveGame: React.FC<ActiveGameProps> = ({ initialGame, onExit }) => {
  const [gameState, setGameState] = useState<GameState>(initialGame.state);
  const [history, setHistory] = useState<HistoryEntry[]>(initialGame.history);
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

  // Auto-save every change (game + undo history) on the device
  useEffect(() => {
    saveGame({ version: 1, state: gameState, history });
  }, [gameState, history]);

  // Hide the undo message after a few seconds
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Call once per user move, before changing any state, so the move can be undone
  const recordMove = () => setHistory(h => pushHistory(h, gameState));

  const handleUndo = () => {
    const r = undo(history, gameState);
    if (!r) return;
    setToast(describeUndo(gameState, r.state));
    setGameState(r.state);
    setHistory(r.history);
    setBetAmount('');
    setErrorMsg(null);
    setSelectedChallengerId(proposeChallenger(r.state));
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
    const amount = parseFloat(val);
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

  const addLog = (message: string, type: GameLog['type'], amount?: number, movements?: Movement[]) => {
    setGameState(prev => ({
      ...prev,
      logs: [{
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        message,
        type,
        amount,
        movements
      }, ...prev.logs]
    }));
  };

  const startRound = () => {
    recordMove();
    const totalAnte = toCurrency(gameState.players.length * gameState.ante);
    const firstChallengerId = nextChallengerId(gameState.players, gameState.currentDealerId, [], null);

    setGameState(prev => ({
      ...prev,
      pot: toCurrency(prev.pot + totalAnte),
      roundActive: true
    }));
    
    setSelectedChallengerId(firstChallengerId);
    addLog(
      `Tutti pagano la puntata iniziale (€${gameState.ante.toFixed(2)})`,
      'ante',
      totalAnte,
      anteMovements(gameState.players.map(p => p.id), gameState.ante)
    );
  };

  // Logic to switch dealer (used by Close Bank and Sbancato)
  const performDealerSwitch = (
    reason: 'collect' | 'sbancato',
    finalPot: number,
    challenger?: { id: string; name: string }
  ) => {
    const currentIdx = gameState.players.findIndex(p => p.id === gameState.currentDealerId);
    const nextIdx = (currentIdx + 1) % gameState.players.length;
    const nextDealer = gameState.players[nextIdx];
    const currentDealer = gameState.players[currentIdx];

    // Create logs based on reason
    const newLogs: GameLog[] = [];
    
    if (reason === 'sbancato' && challenger) {
      newLogs.push({
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        message: `SBANCATO! ${challenger.name} svuota il piatto. Il turno passa a ${nextDealer.name}.`,
        type: 'loss',
        amount: -finalPot // Shows the loss amount
      });
       // Prepend the specific hand result log as well
       newLogs.push({
        id: crypto.randomUUID(),
        timestamp: Date.now() - 1,
        message: `${challenger.name} vince la mano contro il banco`,
        type: 'loss',
        amount: -finalPot,
        // Only this entry moves money: the SBANCATO entry above is informational
        movements: handMovements(challenger.id, finalPot, 'player')
      });
    } else {
      newLogs.push({
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        message: `Fine turno! ${currentDealer.name} incassa il piatto rimanente`,
        type: 'collect',
        amount: finalPot,
        movements: collectMovements(currentDealer.id, finalPot)
      });
    }

    setGameState(prev => ({
      ...prev,
      pot: 0,
      roundActive: false,
      currentDealerId: nextDealer.id,
      gameRound: 1, // Reset round for new dealer
      playersPlayedThisRound: [],
      players: prev.players.map(p => ({
        ...p,
        isDealer: p.id === nextDealer.id
      })),
      logs: [...newLogs, ...prev.logs]
    }));

    setSelectedChallengerId('');
    setBetAmount('');
    setErrorMsg(null);
  };

  const handleTransaction = (winner: 'player' | 'dealer') => {
    // Cents only, so the pot and the balance movements use the same value
    const amount = toCurrency(parseFloat(betAmount));
    if (isNaN(amount) || amount <= 0) return;

    // Safety check: Player cannot win more than pot (using epsilon for float safety)
    if (winner === 'player' && (amount - gameState.pot) > 0.01) {
      setErrorMsg("Impossibile pagare più del piatto disponibile.");
      return;
    }

    const challenger = gameState.players.find(p => p.id === selectedChallengerId);
    if (!challenger) return;
    // One play per player per giro
    if (gameState.playersPlayedThisRound.includes(challenger.id)) return;
    recordMove();

    // The giro change and the next proposal come from this one calculation
    const giro = giroAfterHand(
      gameState.players,
      gameState.currentDealerId,
      gameState.playersPlayedThisRound,
      challenger.id
    );

    if (winner === 'player') {
      const remainingPot = toCurrency(gameState.pot - amount);
      
      // SBANCATO Logic: Check if pot is effectively zero
      if (isApproximatelyZero(remainingPot)) {
        performDealerSwitch('sbancato', amount, { id: challenger.id, name: challenger.name });
        return; 
      }

      // Normal Player Win
      setGameState(prev => {
        return updateRoundProgress({
          ...prev,
          pot: remainingPot,
          logs: [{
            id: crypto.randomUUID(),
            timestamp: Date.now(),
            message: `${challenger.name} vince la mano contro il banco`,
            type: 'loss',
            amount: -amount,
            movements: handMovements(challenger.id, amount, 'player')
          }, ...prev.logs]
        }, giro);
      });

    } else {
      // Dealer wins
      setGameState(prev => {
        const updatedPot = toCurrency(prev.pot + amount);
        return updateRoundProgress({
          ...prev,
          pot: updatedPot,
          logs: [{
            id: crypto.randomUUID(),
            timestamp: Date.now(),
            message: `${challenger.name} perde. Paga al piatto`,
            type: 'win',
            amount: amount,
            movements: handMovements(challenger.id, amount, 'dealer')
          }, ...prev.logs]
        }, giro);
      });
    }
    
    // Auto-select next player
    setSelectedChallengerId(giro.nextId);
    setBetAmount('');
    setErrorMsg(null);
  };

  // One play per player per giro: when everyone has played, the next giro starts
  const updateRoundProgress = (
    state: GameState,
    { played, giroComplete }: { played: string[]; giroComplete: boolean }
  ): GameState => {
    if (!giroComplete) return { ...state, playersPlayedThisRound: played };

    const newGameRound = state.gameRound + 1;
    return {
      ...state,
      gameRound: newGameRound,
      playersPlayedThisRound: played,
      logs: [{
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        message: `Tutti i giocatori hanno giocato. Inizia il Giro ${newGameRound} per questo mazziere.`,
        type: 'info'
      }, ...state.logs]
    };
  };

  const closeBank = () => {
    if (!getCurrentDealer()) return;
    recordMove();
    performDealerSwitch('collect', gameState.pot);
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
             <span>Ante: €{gameState.ante.toFixed(2)}</span>
          </div>
        </div>
        
        <div className="flex flex-col items-center justify-center py-4">
          <h2 className="text-green-200 text-sm uppercase tracking-wider font-bold mb-1">Piatto Corrente</h2>
          <div className="text-5xl font-mono font-bold text-yellow-400 drop-shadow-lg flex items-start">
            <span className="text-2xl mt-2 mr-1">€</span>
            {gameState.pot.toFixed(2)}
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
                    È il turno di <strong>{dealer?.name}</strong>. Tutti i giocatori devono versare la puntata iniziale di €{gameState.ante.toFixed(2)}.
                  </p>
                  <button
                    onClick={startRound}
                    className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-4 rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2"
                  >
                    <Coins size={20} />
                    Raccogli Puntate (€{toCurrency(gameState.players.length * gameState.ante).toFixed(2)})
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
                          type="number"
                          step="0.10"
                          min="0"
                          max={gameState.pot}
                          value={betAmount}
                          onChange={(e) => handleBetChange(e.target.value)}
                          placeholder="0.00"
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
                          onClick={() => handleBetChange(gameState.ante.toFixed(2))}
                          disabled={gameState.pot < gameState.ante || hasError}
                          className="text-xs bg-gray-100 hover:bg-gray-200 border border-gray-200 text-gray-700 py-1.5 px-3 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Ante (€{gameState.ante.toFixed(2)})
                        </button>
                        <button
                          onClick={() => handleBetChange(Math.max(0, toCurrency(gameState.pot - gameState.ante)).toFixed(2))}
                          disabled={gameState.pot < gameState.ante || hasError}
                          className="text-xs bg-blue-50 hover:bg-blue-100 border border-blue-100 text-blue-700 py-1.5 px-3 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Piatto - Ante (€{Math.max(0, toCurrency(gameState.pot - gameState.ante)).toFixed(2)})
                        </button>
                        <button
                          onClick={() => handleBetChange(gameState.pot.toFixed(2))}
                          disabled={isAllInDisabled || hasError}
                          title={isAllInDisabled ? "Non disponibile al primo giro del mazziere" : "Punta tutto il piatto"}
                          className={`text-xs border py-1.5 px-3 rounded-md transition-colors font-bold ${
                            isAllInDisabled || hasError
                              ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed decoration-slice'
                              : 'bg-yellow-50 hover:bg-yellow-100 border-yellow-200 text-yellow-800'
                          }`}
                        >
                          Tutto (€{gameState.pot.toFixed(2)})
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
                          {log.type === 'loss' ? '-' : '+'}€{Math.abs(log.amount).toFixed(2)}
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
                  <span className="font-mono font-bold">€{gameState.pot.toFixed(2)}</span>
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