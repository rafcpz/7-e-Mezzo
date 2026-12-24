// The standings and the numbers of the evening: in the panels of the table phone and, when the game is over,
// on the page of every other one. It must not import the game store.
import React, { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { BotMark } from './BotMark';
import { Button } from './Button';
import type { GameRules, Player } from '../types';
import { formatBalance, formatEuro, isApproximatelyZero, rankPlayers } from '../balances';
import { giriText, type GameStats } from '../stats';
import { balanceTone } from './PlayerStrip';

export interface EveningProps {
  players: Player[];
  balances: Record<string, number>;
  pot: number;
  stats: GameStats;
  rules: Pick<GameRules, 'giriPerDealer' | 'recoverGiri'>;
  over?: boolean; // everybody has had their giri: whoever is next at the bank does not have it
}

// Plain-text summary of the evening, ready to paste in the group chat
const summaryText = (players: Player[], balances: Record<string, number>, pot: number, stats: GameStats): string => {
  const lines = ['7 e Mezzo — Riepilogo della serata'];
  rankPlayers(players, balances).forEach((p, i) => lines.push(`${i + 1}. ${p.name} ${formatBalance(balances[p.id] ?? 0)}${p.away ? ' (uscito)' : ''}`));
  if (!isApproximatelyZero(pot)) lines.push(`Ancora nel piatto: ${formatEuro(pot)}`);
  if (stats.hasActivity) {
    lines.push(`Chi ha sbancato: ${stats.sbancatiRanking.length ? stats.sbancatiRanking.map((p) => `${p.name} ×${p.sbancati}`).join(', ') : 'nessuno'}`);
    lines.push(`Vincita più grande: ${stats.biggestWin ? `${stats.biggestWin.name} ${formatEuro(stats.biggestWin.amount)} (${stats.biggestWin.kind === 'collect' ? 'banco' : 'mano'})` : 'nessuna'}`);
    lines.push(`Giri da mazziere: ${stats.players.map((p) => `${p.name} ${p.giri}`).join(', ')}`);
  }
  return lines.join('\n');
};

// End-of-night numbers: who emptied the pot, the biggest win, the giri held as dealer.
const SeasonStats: React.FC<Pick<EveningProps, 'stats' | 'rules' | 'over'>> = ({ stats, rules, over }) => (
  <section aria-label="Statistiche della serata" className="rounded-xl bg-black/20 px-3 py-2.5 text-sm space-y-2.5">
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-felt-faint shrink-0">Chi ha sbancato</span>
      {stats.sbancatiRanking.length === 0 ? (
        <span className="text-felt-faint">Nessuno</span>
      ) : (
        <span className="text-right text-white min-w-0">
          {stats.sbancatiRanking.map((p, i) => (
            <React.Fragment key={p.id}>
              {i > 0 && <span className="text-felt-faint">, </span>}
              <span className="font-display">{p.name}</span>
              <span className="font-display font-bold text-gold-text tabular-nums"> ×{p.sbancati}</span>
            </React.Fragment>
          ))}
        </span>
      )}
    </div>
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-felt-faint shrink-0">Vincita più grande</span>
      {stats.biggestWin ? (
        <span className="text-right text-white min-w-0">
          <span className="font-display">{stats.biggestWin.name}</span>{' '}
          <span className="font-display font-bold text-win tabular-nums whitespace-nowrap">{formatEuro(stats.biggestWin.amount)}</span>
          <span className="text-xs text-felt-faint"> ({stats.biggestWin.kind === 'collect' ? 'banco' : 'mano'})</span>
        </span>
      ) : (
        <span className="text-felt-faint">Nessuna</span>
      )}
    </div>
    <div>
      <p className="text-felt-faint mb-1">Giri da mazziere</p>
      <ul className="divide-y divide-white/5">
        {stats.players.map((p) => (
          <li key={p.id} className="flex items-baseline justify-between gap-3 py-1">
            <span className="min-w-0 truncate font-display text-white">
              {p.name}
              {p.isCurrentDealer && !over && <span className="ml-2 font-sans text-xs text-gold-text">in banca</span>}
            </span>
            <span className={`font-display font-bold tabular-nums whitespace-nowrap ${p.giri > 0 ? 'text-white' : 'text-felt-faint'}`}>
              {giriText(p, rules)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

/** The standings, what is still in the pot and the numbers of the evening. */
export const Evening: React.FC<EveningProps> = ({ players, balances, pot, stats, rules, over = false }) => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    const text = summaryText(players, balances, pot, stats);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Fallback for browsers without the async clipboard (old Safari, insecure context)
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
        setCopied(true);
      } catch {
        // nothing to do: the button simply does not confirm
      }
    }
  };

  return (
    <>
      <ol className="divide-y divide-white/10">
        {rankPlayers(players, balances).map((p, i) => (
          <li key={p.id} className="flex items-center justify-between py-2 gap-3">
            <span className="flex items-center gap-3 min-w-0">
              <span className="text-felt-faint tabular-nums w-5 text-right shrink-0">{i + 1}.</span>
              <span className="font-display text-white truncate">{p.name}{p.bot && <BotMark className="ml-1.5 text-felt-text" />}</span>
              {p.away && <span className="shrink-0 text-xs text-felt-faint">uscito</span>}
            </span>
            <span className={`font-display font-bold tabular-nums whitespace-nowrap ${balanceTone(balances[p.id] ?? 0)}`}>
              {formatBalance(balances[p.id] ?? 0)}
            </span>
          </li>
        ))}
      </ol>
      {!isApproximatelyZero(pot) && (
        <p className="flex items-center justify-between text-sm font-medium text-gold-text bg-gold/10 border border-gold/40 rounded-lg px-3 py-2">
          <span>Ancora nel piatto</span>
          <span className="font-display font-bold tabular-nums">{formatEuro(pot)}</span>
        </p>
      )}
      {stats.hasActivity && <SeasonStats stats={stats} rules={rules} over={over} />}
      <Button variant="secondary" size="sm" className="w-full gap-2" onClick={copy}>
        {copied ? <Check size={16} className="text-win" /> : <Copy size={16} />}
        <span aria-live="polite">{copied ? 'Copiato!' : 'Copia riepilogo'}</span>
      </Button>
    </>
  );
};
