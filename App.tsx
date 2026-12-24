import { Suspense, lazy, useEffect, useState } from 'react';
import { GameSetup } from './components/GameSetup';
import { ActiveGame } from './components/ActiveGame';
import { ResumeGame } from './components/ResumeGame';
import { PrivacyLink } from './components/PrivacyLink';
import { isPrivacyHash } from './legal';
import { GameRules, GameView, SavedGame } from './types';
import { createGameState, type Seat } from './gameState';
import { loadSettings, saveSettings, type DeckChoice } from './settings';
import { newGameCards } from './carte/newGame';
import { clearGame, loadGame } from './storage';
import { endHosting, loadHostedRoom, parseWatchHash, saveMe } from './sync/room';
import { loadChannel } from './sync/loadChannel';

// Closes the room this device hosts, if any, and forgets it; never waits, never throws
const closeHostedRoom = () => {
  // Nothing hosted: do not download the sync layer for people who never share
  if (loadHostedRoom() === null) return;
  void loadChannel().then(channel => endHosting(channel), () => endHosting(null)).catch(() => {});
};

// The watch page never touches the game store, the sounds or the plate: its own chunk
const WatchView = lazy(() => import('./components/WatchView'));
const PrivacyPage = lazy(() => import('./components/PrivacyPage'));

function App() {
  const [hash, setHash] = useState(() => location.hash);
  const [currentView, setCurrentView] = useState<GameView>(GameView.SETUP);
  const [game, setGame] = useState<SavedGame | null>(null);
  // A game saved on this device from an earlier visit, if any
  const [saved, setSaved] = useState<SavedGame | null>(() => loadGame());

  // A room left without a saved game (the game was deleted elsewhere) is closed at start
  useEffect(() => {
    if (loadGame() === null) closeHostedRoom();
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setHash(location.hash);
      // The watch page and the privacy page take the game screen down. Coming back, that screen must not restart from
      // the `game` it was first given (its store would save it over the real one): offer the save.
      if (parseWatchHash(location.hash).kind !== 'none' || isPrivacyHash(location.hash)) {
        setGame(null);
        setCurrentView(GameView.SETUP);
        setSaved(loadGame());
      }
    };
    addEventListener('hashchange', onHashChange);
    return () => removeEventListener('hashchange', onHashChange);
  }, []);

  const handleResume = () => {
    setGame(saved);
    setCurrentView(GameView.PLAY);
  };

  const handleNewGame = () => {
    clearGame();
    saveMe(null);
    closeHostedRoom();
    setSaved(null);
  };

  const handleStartGame = (seats: Seat[], anteAmount: number, rules: GameRules, deck: DeckChoice) => {
    // Remember the choices for the next game; before ActiveGame mounts, so its settings load sees them
    saveSettings({ ...loadSettings(), lastGame: { ante: anteAmount, rules, deck } });
    const state = createGameState(seats, anteAmount, rules);
    // One person against the app's players: this phone is theirs
    const people = state.players.filter(p => !p.bot);
    if (deck === 'app' && people.length === 1) saveMe(people[0].id);
    setGame({ version: 1, state, history: [], ...(deck === 'app' ? { cards: newGameCards() } : {}) });
    setCurrentView(GameView.PLAY);
  };

  // Leaving the table ends the evening: the saved game is deleted
  const handleExit = () => {
    clearGame();
    saveMe(null);
    closeHostedRoom();
    setGame(null);
    setSaved(null);
    setCurrentView(GameView.SETUP);
  };

  if (isPrivacyHash(hash)) {
    return (
      <Suspense fallback={<p role="status" className="p-6 text-center font-sans text-felt-text">Carico la pagina…</p>}>
        <PrivacyPage />
      </Suspense>
    );
  }

  // Watching a shared game: no saved game, no "Riprendi"
  const route = parseWatchHash(hash);
  if (route.kind !== 'none') {
    return (
      <div className="min-h-screen">
        <Suspense fallback={<p role="status" className="p-6 text-center font-sans text-felt-text">Carico la partita…</p>}>
          <WatchView roomId={route.kind === 'watch' ? route.roomId : null} />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      {currentView === GameView.PLAY && game ? (
        <ActiveGame initialGame={game} onExit={handleExit} />
      ) : saved ? (
        <ResumeGame game={saved} onResume={handleResume} onNewGame={handleNewGame} />
      ) : (
        <GameSetup onStartGame={handleStartGame} />
      )}
      {!(currentView === GameView.PLAY && game) && (
        <footer className="mx-auto max-w-[440px] px-4 pb-4 text-center text-sm text-felt-text">
          <p>Un gioco tra amici: l'app tiene solo il conto, non gestisce denaro.</p>
          <PrivacyLink />
        </footer>
      )}
    </div>
  );
}

export default App;
