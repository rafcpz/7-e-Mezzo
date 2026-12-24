import React from 'react';
import { Check } from 'lucide-react';
import { Player } from '../types';
import { BotMark } from './BotMark';
import { formatBalance, formatEuro, isApproximatelyZero } from '../balances';

export const balanceTone = (value: number): string =>
  isApproximatelyZero(value) ? 'text-felt-soft' : value > 0 ? 'text-win' : 'text-loss';

/** Scrolls a player's card into view when it sits outside the visible area (before coins fly to it). */
export async function revealCard(el: Element | null | undefined, reduced: boolean): Promise<void> {
  try {
    if (!el) return;
    const b = el.getBoundingClientRect();
    if (b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth) return;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
    await new Promise<void>(r => setTimeout(r, reduced ? 0 : 320));
  } catch {
    // never throw: the plate's queue would jam
  }
}

/** The pulse on the card that received coins, with a "+0,50 €" floating up from it. Never throws. */
export function celebrateCard(el: Element | null | undefined, cents: number, reduced: boolean): void {
  try {
    if (!el) return;
    if (!reduced) {
      el.animate(
        [
          {},
          { transform: 'scale(1.07)', backgroundColor: 'rgba(201,164,69,.35)', boxShadow: 'inset 0 0 0 1.5px var(--color-gold), 0 0 22px rgba(255,214,120,.55)', offset: 0.3 },
          {},
        ],
        { duration: 700, easing: 'ease' },
      );
    }
    const b = el.getBoundingClientRect();
    const f = document.createElement('div');
    f.textContent = `+${formatEuro(cents / 100)}`;
    f.style.cssText = `position:fixed;z-index:30;pointer-events:none;left:${b.left + b.width / 2}px;top:${b.top - 6}px;transform:translate(-50%,0);font:700 20px 'Bodoni Moda',serif;color:#9FE0B0;text-shadow:0 1px 3px rgba(0,0,0,.6)`;
    document.body.append(f);
    const a = f.animate(
      [
        { opacity: 0, transform: 'translate(-50%, 6px)' },
        { opacity: 1, transform: 'translate(-50%, -10px)', offset: 0.25 },
        { opacity: 0, transform: 'translate(-50%, -34px)' },
      ],
      { duration: reduced ? 1200 : 1100, easing: 'ease-out' },
    );
    a.finished.then(() => f.remove(), () => f.remove());
  } catch {
    // never throw: the plate's queue would jam
  }
}

interface Props {
  players: Player[];
  dealerId: string | null;
  challengerId: string | null; // whoever is playing now
  balances: Record<string, number>;
  played: string[];
}

/** The other players, on the phone of one of them. */
export const PlayerStrip: React.FC<Props> = ({ players, dealerId, challengerId, balances, played }) => (
  <ul className="grid grid-cols-[repeat(auto-fit,minmax(96px,1fr))] gap-2">
    {players.map(p => {
      const turn = p.id === challengerId;
      const dealer = p.id === dealerId;
      return (
        <li
          key={p.id}
          className={`relative flex min-w-0 flex-col items-center rounded-xl px-1 py-1.5 leading-tight ${turn ? 'bg-gold text-ink' : 'bg-felt-dark text-white'} ${
            dealer ? 'inset-shadow-outline-gold' : 'inset-shadow-hairline'
          }`}
        >
          <span className="flex max-w-full items-center gap-1">
            <span className="truncate font-display text-lead font-bold">{p.name}</span>
            {p.bot && <BotMark size={14} />}
            {dealer && <span className="sr-only">, mazziere</span>}
          </span>
          <span data-testid="card-balance" className="max-w-full truncate text-body tabular-nums">{formatBalance(balances[p.id] ?? 0)}</span>
          {played.includes(p.id) && (
            <Check size={12} className="absolute right-1.5 top-1.5 text-win" aria-label="già giocato in questo giro" />
          )}
        </li>
      );
    })}
  </ul>
);
