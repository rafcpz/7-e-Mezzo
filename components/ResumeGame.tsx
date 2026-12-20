import React, { useState } from 'react';
import { PlayCircle, Crown, Users, Coins, Trash2 } from 'lucide-react';
import { SavedGame } from '../types';
import { formatEuro } from '../balances';

interface ResumeGameProps {
  game: SavedGame;
  onResume: () => void;
  onNewGame: () => void;
}

export const ResumeGame: React.FC<ResumeGameProps> = ({ game, onResume, onNewGame }) => {
  const [confirming, setConfirming] = useState(false);
  const { players, pot, currentDealerId } = game.state;
  const dealer = players.find(p => p.id === currentDealerId);

  return (
    <div className="w-full max-w-2xl mx-auto p-6">
      <div className="text-center mb-10">
        <h1 className="text-4xl font-extrabold text-white mb-2 drop-shadow-md">7 e Mezzo</h1>
      </div>

      <div className="bg-white/95 backdrop-blur rounded-2xl shadow-2xl overflow-hidden">
        {!confirming ? (
          <>
            <div className="p-6">
              <h2 className="text-xl font-bold text-gray-800 mb-4">Partita in corso</h2>
              <p className="flex items-center gap-2 text-gray-700 mb-2">
                <Users size={18} className="text-gray-400" />
                {players.length} giocatori
                <span className="text-gray-300">·</span>
                <Coins size={18} className="text-yellow-600" />
                Piatto <span className="font-mono font-bold">{formatEuro(pot)}</span>
              </p>
              <p className="flex items-center gap-2 text-gray-700">
                <Crown size={18} className="text-yellow-500" />
                Mazziere: <strong>{dealer?.name ?? '—'}</strong>
              </p>
            </div>
            <div className="p-6 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row gap-3">
              <button
                onClick={onResume}
                className="flex-1 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white py-4 rounded-xl font-bold text-lg shadow-lg flex items-center justify-center gap-3"
              >
                <PlayCircle size={24} />
                Riprendi
              </button>
              <button
                onClick={() => setConfirming(true)}
                className="sm:w-48 bg-white border border-gray-300 text-gray-700 py-4 rounded-xl font-medium hover:bg-gray-50"
              >
                Nuova partita
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="p-6 text-center">
              <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 size={24} />
              </div>
              <h2 className="text-lg font-bold text-gray-900 mb-2">Cancellare la partita salvata?</h2>
              <p className="text-gray-500 text-sm">Il piatto, i saldi e lo storico della partita in corso verranno persi.</p>
            </div>
            <div className="flex border-t border-gray-100 bg-gray-50 p-2 gap-2">
              <button
                onClick={() => setConfirming(false)}
                className="flex-1 px-4 py-2 bg-white border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
              >
                Annulla
              </button>
              <button
                onClick={onNewGame}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700"
              >
                Sì, nuova partita
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
