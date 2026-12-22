import React from 'react';
import { X, Coins, TrendingUp, TrendingDown, HandCoins, Info, UserPlus, UserMinus, SkipForward } from 'lucide-react';
import { GameLog } from '../types';
import { formatBalance, formatEuro, potAfterLogs, shownAmount } from '../balances';
import { balanceTone } from './PlayerStrip';

interface Props {
  logs: GameLog[];
  onClose: () => void;
}

// One formatter for every row: constructing a new DateTimeFormat per timestamp is costly
// with a long history. Italian 24h time, e.g. "14:05:09".
const logTimeFormat = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// An icon and a colour per kind of move, so the history reads at a glance. 'win' and 'loss' are
// the bank's side: a 'win' entry is a player who lost the hand, so it points down
const LOG_ICON: Record<GameLog['type'], typeof Coins> = {
  ante: Coins, win: TrendingDown, loss: TrendingUp, collect: HandCoins, info: Info, seat: Info, skip: SkipForward,
};
const LOG_TONE: Record<GameLog['type'], string> = {
  ante: 'text-gold', win: 'text-loss', loss: 'text-win', collect: 'text-gold', info: 'text-felt-faint', seat: 'text-felt-faint', skip: 'text-felt-faint',
};

const iconFor = (log: GameLog) => (log.type === 'seat' ? (log.message.startsWith('Esce') ? UserMinus : UserPlus) : LOG_ICON[log.type]);

export const HistoryPanel: React.FC<Props> = ({ logs, onClose }) => {
  // The pot after each entry, replayed from the movements (newest entries are at the top)
  const pots = potAfterLogs(logs);
  return (
    <div className="fixed inset-0 z-40 bg-black/60 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Storico"
        className="w-full max-w-[440px] max-h-[calc(100dvh-24px)] sm:max-h-[80vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-felt-deep text-felt-text shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h3 className="font-display text-xl text-white">Storico</h3>
          <button onClick={onClose} aria-label="Chiudi lo storico" className="p-2 text-felt-soft"><X size={20} /></button>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 divide-y divide-white/10">
          {logs.length === 0 ? (
            <li className="py-8 text-center text-felt-faint">Nessun movimento registrato</li>
          ) : (
            logs.map(log => {
              const Icon = iconFor(log);
              const pot = pots.get(log.id);
              const amount = shownAmount(log);
              return (
                <li key={log.id} className="flex items-start gap-3 py-2.5">
                  <span className={`mt-0.5 shrink-0 ${LOG_TONE[log.type]}`} aria-hidden="true"><Icon size={16} /></span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm">{log.message}</p>
                    <p className="text-xs text-felt-faint">
                      {logTimeFormat.format(new Date(log.timestamp))}
                      {pot !== undefined && <> · Piatto {formatEuro(pot)}</>}
                    </p>
                  </div>
                  {amount !== undefined && (
                    <span className={`font-display font-bold tabular-nums whitespace-nowrap ${balanceTone(amount)}`}>
                      {formatBalance(amount)}
                    </span>
                  )}
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
};
