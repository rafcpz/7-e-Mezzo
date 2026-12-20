import { useState } from 'react';
import { GameSetup } from './components/GameSetup';
import { ActiveGame } from './components/ActiveGame';
import { ResumeGame } from './components/ResumeGame';
import { GameView, SavedGame } from './types';
import { createGameState } from './gameState';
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

  const handleStartGame = (playerNames: string[], anteAmount: number) => {
    setGame({ version: 1, state: createGameState(playerNames, anteAmount), history: [] });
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
    <div className="min-h-screen bg-[#0f3d24] bg-[radial-gradient(#14532d_1px,transparent_1px)] [background-size:16px_16px]">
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
