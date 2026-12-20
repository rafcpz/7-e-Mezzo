import React from 'react';
import { X } from 'lucide-react';
import { GameLog } from '../types';
import { formatEuro } from '../balances';

interface Props {
  logs: GameLog[];
  onClose: () => void;
}

export const HistoryPanel: React.FC<Props> = ({ logs, onClose }) => (
  <div className="fixed inset-0 z-40 bg-black/60 flex items-end sm:items-center justify-center" onClick={onClose}>
    <div
      role="dialog"
      aria-label="Storico"
      className="w-full max-w-[440px] max-h-[80vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-felt-deep text-[#EAF3EC] shadow-2xl"
      onClick={e => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-5 pt-4 pb-2">
        <h3 className="font-display text-xl text-white">Storico</h3>
        <button onClick={onClose} aria-label="Chiudi lo storico" className="p-2 text-[#CFE5D6]"><X size={20} /></button>
      </div>
      <ul className="overflow-y-auto px-5 pb-5 divide-y divide-white/10">
        {logs.length === 0 ? (
          <li className="py-8 text-center text-[#9DBFA9]">Nessun movimento registrato</li>
        ) : (
          logs.map(log => (
            <li key={log.id} className="flex items-start gap-3 py-2.5">
              <div className="flex-1 min-w-0">
                <p className="text-sm">{log.message}</p>
                <p className="text-xs text-[#9DBFA9]">{new Date(log.timestamp).toLocaleTimeString()}</p>
              </div>
              {log.amount !== undefined && (
                <span className={`font-display font-bold tabular-nums whitespace-nowrap ${log.type === 'loss' ? 'text-loss' : 'text-win'}`}>
                  {log.type === 'loss' ? '−' : '+'}{formatEuro(Math.abs(log.amount))}
                </span>
              )}
            </li>
          ))
        )}
      </ul>
    </div>
  </div>
);
