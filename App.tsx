import { useState } from 'react';
import { GameSetup } from './components/GameSetup';
import { ActiveGame } from './components/ActiveGame';
import { ResumeGame } from './components/ResumeGame';
import { GameRules, GameView, SavedGame } from './types';
import { createGameState, SETUP_DEFAULT_RULES } from './gameState';
import { clearGame, loadGame } from './storage';

function App() {
  const [currentView, setCurrentView] = useState<GameView>(GameView.SETUP);
  const [game, setGame] = useState<SavedGame | null>(null);
  // A game saved on this device from an earlier visit, if any
  const [saved, setSaved] = useState<SavedGame | null>(() => loadGame());

  const handleResume = () => {
    setGame(saved);
    setCurrentView(GameView.PLAY);
  };

  const handleNewGame = () => {
    clearGame();
    setSaved(null);
  };

  const handleStartGame = (playerNames: string[], anteAmount: number, rules: GameRules = SETUP_DEFAULT_RULES) => {
    setGame({ version: 1, state: createGameState(playerNames, anteAmount, rules), history: [] });
    setCurrentView(GameView.PLAY);
  };

  // Leaving the table ends the evening: the saved game is deleted
  const handleExit = () => {
    clearGame();
    setGame(null);
    setSaved(null);
    setCurrentView(GameView.SETUP);
  };

  return (
    <div className="min-h-screen">
      {currentView === GameView.PLAY && game ? (
        <ActiveGame initialGame={game} onExit={handleExit} />
      ) : saved ? (
        <ResumeGame game={saved} onResume={handleResume} onNewGame={handleNewGame} />
      ) : (
        <GameSetup onStartGame={handleStartGame} />
      )}
    </div>
  );
}

export default App;
