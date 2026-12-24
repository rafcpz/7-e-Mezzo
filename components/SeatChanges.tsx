import React, { useState } from 'react';
import { Bot, UserMinus, UserPlus } from 'lucide-react';
import { Player } from '../types';
import { formatBalance } from '../balances';
import { seatedPlayers } from '../gameState';
import { balanceTone } from './PlayerStrip';
import { BotMark } from './BotMark';
import { Button } from './Button';
import { Sheet } from './Sheet';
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
    <Sheet title="Chi entra, chi esce?" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-3">
        <p className="text-sm text-felt-faint mb-1">Al tavolo</p>
        <ul className="divide-y divide-white/10">
          {seated.map(p => row(p, (
            <Button size="pill" className="shrink-0 gap-1.5" disabled={seated.length <= 2 || (people.length === 1 && !p.bot)} aria-label={`Esce ${p.name}`} onClick={() => run(onRemove(p.id))}>
              <UserMinus size={16} aria-hidden="true" />Esce
            </Button>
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
                <Button size="pill" className="shrink-0 gap-1.5" aria-label={`Rientra ${p.name}`} onClick={() => run(onRejoin(p.id))}>
                  <UserPlus size={16} aria-hidden="true" />Rientra
                </Button>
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
          <Button type="submit" size="pill" className="shrink-0">Aggiungi</Button>
        </form>
        {bots && (
          <Button
            variant="secondary"
            size="sm"
            className="mt-2 w-full gap-2"
            onClick={() => run(onAdd(freeBotName(players.map(p => p.name), cryptoInt), true))}
          >
            <Bot size={18} aria-hidden="true" /> Aggiungi un giocatore dell'app
          </Button>
        )}
        {error && <p role="alert" className="text-loss text-sm mt-2 font-medium">{error}</p>}
      </div>
      <div className="p-3 shrink-0">
        <Button className="w-full" onClick={onClose}>Fatto</Button>
      </div>
    </Sheet>
  );
};
