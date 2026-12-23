import React, { useState } from 'react';
import { Bot, X, UserMinus, UserPlus } from 'lucide-react';
import { Player } from '../types';
import { formatBalance } from '../balances';
import { seatedPlayers } from '../gameState';
import { balanceTone } from './PlayerStrip';
import { BotMark } from './BotMark';
import { freeBotName } from '../carte/bots';
import { cryptoInt } from '../carte/deck';

interface Props {
  players: Player[];
  balances: Record<string, number>;
  bots: boolean; // the app's own players may sit down too
  onAdd: (name: string, bot?: boolean) => string | null;
  onRemove: (id: string) => string | null;
  onRejoin: (id: string) => string | null;
  onClose: () => void;
}

const action = 'shrink-0 min-h-[44px] min-w-[44px] rounded-full px-4 text-sm font-semibold bg-porcelain text-ink disabled:opacity-40';

// Who sits at the table between one bank and the next. Every button acts at once (one undo step each).
export const SeatChanges: React.FC<Props> = ({ players, balances, bots, onAdd, onRemove, onRejoin, onClose }) => {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const seated = seatedPlayers(players);
  const away = players.filter(p => p.away);
  const people = seated.filter(p => !p.bot);

  const run = (result: string | null) => setError(result);
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const result = onAdd(name);
    setError(result);
    if (result === null) setName('');
  };

  const row = (p: Player, button: React.ReactNode) => (
    <li key={p.id} className="flex items-center justify-between gap-3 py-1.5">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-white">{p.name}{p.bot && <BotMark className="ml-1.5 text-felt-text" />}</span>
        <span className={`text-xs tabular-nums ${balanceTone(balances[p.id] ?? 0)}`}>{formatBalance(balances[p.id] ?? 0)}</span>
      </span>
      {button}
    </li>
  );

  return (
    <div className="fixed inset-0 z-40 bg-black/60 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Chi entra, chi esce?"
        className="w-full max-w-[440px] max-h-[calc(100dvh-24px)] sm:max-h-[80vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-felt-deep text-felt-text shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2 shrink-0">
          <h3 className="font-display text-xl text-white">Chi entra, chi esce?</h3>
          <button onClick={onClose} aria-label="Chiudi" className="min-w-[44px] min-h-[44px] grid place-items-center text-felt-soft"><X size={20} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-3">
          <p className="text-sm text-felt-faint mb-1">Al tavolo</p>
          <ul className="divide-y divide-white/10">
            {seated.map(p => row(p, (
              <button className={action} disabled={seated.length <= 2 || (people.length === 1 && !p.bot)} aria-label={`Esce ${p.name}`} onClick={() => run(onRemove(p.id))}>
                <span className="inline-flex items-center gap-1.5"><UserMinus size={16} aria-hidden="true" />Esce</span>
              </button>
            )))}
          </ul>
          {seated.length <= 2 && (
            <p className="text-felt-muted text-sm mt-2">Al tavolo devono restare almeno 2 giocatori.</p>
          )}
          {seated.length > 2 && people.length === 1 && (
            <p className="text-felt-muted text-sm mt-2">Al tavolo deve restare almeno una persona.</p>
          )}
          {away.length > 0 && (
            <>
              <p className="text-sm text-felt-faint mt-3 mb-1">Usciti</p>
              <ul className="divide-y divide-white/10">
                {away.map(p => row(p, (
                  <button className={action} aria-label={`Rientra ${p.name}`} onClick={() => run(onRejoin(p.id))}>
                    <span className="inline-flex items-center gap-1.5"><UserPlus size={16} aria-hidden="true" />Rientra</span>
                  </button>
                )))}
              </ul>
            </>
          )}
          <form onSubmit={add} className="mt-4 flex gap-2">
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Nome di chi entra"
              aria-label="Nome di chi entra"
              maxLength={20}
              className="min-w-0 flex-1 min-h-[44px] rounded-xl bg-black/30 px-3 text-white outline-none focus:ring-2 focus:ring-gold"
            />
            <button type="submit" className={action}>Aggiungi</button>
          </form>
          {bots && (
            <button
              type="button"
              className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.25)]"
              onClick={() => run(onAdd(freeBotName(players.map(p => p.name), cryptoInt), true))}
            >
              <Bot size={18} aria-hidden="true" /> Aggiungi un giocatore dell'app
            </button>
          )}
          {error && <p role="alert" className="text-loss text-sm mt-2 font-medium">{error}</p>}
        </div>
        <div className="p-3 shrink-0">
          <button onClick={onClose} className="w-full min-h-[48px] rounded-xl bg-porcelain text-ink font-bold">Fatto</button>
        </div>
      </div>
    </div>
  );
};
