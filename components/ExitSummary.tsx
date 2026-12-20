import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Player } from '../types';
import { formatBalance, formatEuro, isApproximatelyZero, rankPlayers } from '../balances';
import { balanceTone } from './PlayerStrip';

interface Props {
  players: Player[];
  balances: Record<string, number>;
  pot: number;
  onCancel: () => void;
  onExit: () => void;
}

export const ExitSummary: React.FC<Props> = ({ players, balances, pot, onCancel, onExit }) => (
  <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
    <div role="dialog" aria-label="Riepilogo della serata" className="w-full max-w-sm overflow-hidden rounded-2xl bg-felt-deep text-[#EAF3EC] shadow-2xl animate-[fade-in_0.2s_ease-out]">
      <div className="p-6">
        <h3 className="font-display text-xl text-white mb-4 text-center">Riepilogo della serata</h3>
        <ol className="max-h-[60vh] overflow-y-auto divide-y divide-white/10 mb-4">
          {rankPlayers(players, balances).map((p, i) => (
            <li key={p.id} className="flex items-center justify-between py-2 gap-3">
              <span className="flex items-center gap-3 min-w-0">
                <span className="text-[#9DBFA9] tabular-nums w-5 text-right shrink-0">{i + 1}.</span>
                <span className="font-display text-white truncate">{p.name}</span>
              </span>
              <span className={`font-display font-bold tabular-nums whitespace-nowrap ${balanceTone(balances[p.id] ?? 0)}`}>
                {formatBalance(balances[p.id] ?? 0)}
              </span>
            </li>
          ))}
        </ol>
        {!isApproximatelyZero(pot) && (
          <p className="flex items-center justify-between text-sm font-medium text-gold bg-gold/10 border border-gold/40 rounded-lg px-3 py-2 mb-4">
            <span>Ancora nel piatto</span>
            <span className="font-display font-bold tabular-nums">{formatEuro(pot)}</span>
          </p>
        )}
        <p className="flex items-start gap-2 text-[#B5D3BF] text-sm">
          <AlertTriangle size={16} className="text-loss shrink-0 mt-0.5" />
          <span>Uscendo chiudi la serata: il piatto e lo storico verranno cancellati.</span>
        </p>
      </div>
      <div className="flex gap-2 p-2 bg-black/20">
        <button onClick={onCancel} className="flex-1 min-h-[44px] rounded-lg bg-porcelain text-ink font-semibold">Annulla</button>
        <button onClick={onExit} className="flex-1 min-h-[44px] rounded-lg bg-loss text-ink font-semibold">Esci</button>
      </div>
    </div>
  </div>
);
