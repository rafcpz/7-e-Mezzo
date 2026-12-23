import React, { useState } from 'react';
import { PlayCircle, Users, Coins, Trash2, History } from 'lucide-react';
import { SavedGame } from '../types';
import { formatEuro } from '../balances';

interface ResumeGameProps {
  game: SavedGame;
  onResume: () => void;
  onNewGame: () => void;
}

export const ResumeGame: React.FC<ResumeGameProps> = ({ game, onResume, onNewGame }) => {
  const [confirming, setConfirming] = useState(false);
  const { players, pot, currentDealerId, logs } = game.state;
  const dealer = players.find(p => p.id === currentDealerId);
  const lastLog = logs[0];

  return (
    <div className="w-full max-w-[440px] md:max-w-xl mx-auto px-4 py-6 [@media(max-height:620px)]:py-3">
      <div className="text-center mb-8 [@media(max-height:620px)]:mb-4">
        <h1 className="font-display text-5xl font-bold text-white mb-1 [@media(max-height:620px)]:text-3xl">7 e Mezzo</h1>
      </div>

      <div className="bg-felt-deep text-felt-text rounded-2xl shadow-2xl overflow-hidden">
        {!confirming ? (
          <>
            <div className="p-5">
              <h2 className="font-display text-xl font-bold text-white mb-4">Partita in corso</h2>
              <p className="flex items-center gap-2 text-felt-text mb-2">
                <Users size={18} className="text-felt-faint" />
                {players.filter(p => !p.away).length} giocatori
                <span className="text-felt-faint">·</span>
                <Coins size={18} className="text-gold" />
                Piatto <span className="font-display font-bold tabular-nums text-white">{formatEuro(pot)}</span>
              </p>
              <p className="flex items-center gap-2 text-felt-text">
                <span aria-hidden="true" className="text-lg leading-none">🃏</span>
                Mazziere: <strong className="font-display text-white">{dealer?.name ?? '—'}</strong>
              </p>
              {game.cards && <p className="mt-2 text-sm text-felt-muted">Con le carte dell'app</p>}
              <p className="flex items-start gap-2 text-sm text-felt-muted mt-2">
                <History size={16} className="text-felt-faint shrink-0 mt-0.5" />
                <span>
                  {lastLog
                    ? <>Ultima mossa: {lastLog.message}{lastLog.amount !== undefined && ` (${formatEuro(Math.abs(lastLog.amount))})`}</>
                    : 'Nessuna mossa registrata'}
                </span>
              </p>
            </div>
            <div className="p-4 bg-black/20 flex flex-col gap-3">
              <button
                onClick={onResume}
                className="min-h-[56px] bg-porcelain text-ink rounded-xl font-bold text-lg flex items-center justify-center gap-3"
              >
                <PlayCircle size={24} />
                Riprendi
              </button>
              <button
                onClick={() => setConfirming(true)}
                className="min-h-[48px] border border-white/25 text-white rounded-xl font-medium"
              >
                Nuova partita
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="p-5 text-center">
              <div className="w-12 h-12 bg-loss/15 text-loss rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 size={24} />
              </div>
              <h2 className="font-display text-lg font-bold text-white mb-2">Cancellare la partita salvata?</h2>
              <p className="text-felt-muted text-sm">Il piatto, i saldi e lo storico della partita in corso verranno persi.</p>
            </div>
            <div className="flex bg-black/20 p-2 gap-2">
              <button
                onClick={() => setConfirming(false)}
                className="flex-1 min-h-[44px] bg-porcelain text-ink rounded-lg font-semibold"
              >
                Annulla
              </button>
              <button
                onClick={onNewGame}
                className="flex-1 min-h-[44px] bg-loss text-ink rounded-lg font-semibold"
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
