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
          { transform: 'scale(1.07)', backgroundColor: 'rgba(201,164,69,.35)', boxShadow: 'inset 0 0 0 1.5px #C9A445, 0 0 22px rgba(255,214,120,.55)', offset: 0.3 },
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
  meId: string;                // whoever is watching: their card stands out
  balances: Record<string, number>;
  played: string[];
  cardRef: (id: string, el: HTMLElement | null) => void;
}

export const PlayerStrip: React.FC<Props> = ({ players, dealerId, meId, balances, played, cardRef }) => (
  <div className="player-strip grid grid-cols-[repeat(auto-fit,minmax(84px,1fr))] gap-2 px-0.5 pt-2.5 pb-1">
    {players.map(p => {
      const balance = balances[p.id] ?? 0;
      const me = p.id === meId;
      return (
        <div
          key={p.id}
          ref={el => cardRef(p.id, el)}
          data-testid={me ? 'my-card' : undefined}
          className={`relative min-w-0 flex flex-col gap-0.5 rounded-xl px-2 py-1.5 ${me ? 'bg-felt-dark' : 'bg-black/25'} ${
            p.id === dealerId
              ? (me ? 'shadow-[inset_0_0_0_1.5px_var(--color-gold),0_0_0_2px_var(--color-porcelain)]' : 'shadow-[inset_0_0_0_1.5px_var(--color-gold)]')
              : me ? 'shadow-[0_0_0_2px_var(--color-porcelain)]' : 'shadow-[inset_0_0_0_1px_rgba(255,255,255,.08)]'
          }`}
        >
          {me && (
            <span className="absolute -top-2.5 left-1.5 rounded-full bg-porcelain px-1.5 text-[10px] font-bold uppercase leading-[15px] text-ink">
              <span className="sr-only">sei </span>tu
            </span>
          )}
          <span className={`flex items-center gap-1 min-w-0 ${played.includes(p.id) ? 'pr-3' : ''}`} title={p.id === dealerId ? 'Mazziere (banco)' : undefined}>
            <span className="font-display text-[15px] leading-tight text-white truncate">{p.name}</span>
            {p.bot && <BotMark size={14} className="text-felt-text" />}
            {p.id === dealerId && <span role="img" aria-label="Mazziere (banco)" className="shrink-0 text-xs">🃏</span>}
          </span>
          <span data-testid="card-balance" className={`text-sm leading-tight tabular-nums truncate ${balanceTone(balance)}`}>{formatBalance(balance)}</span>
          {played.includes(p.id) && (
            <Check size={12} className="text-win absolute right-1.5 top-1.5" aria-label="già giocato in questo giro" />
          )}
        </div>
      );
    })}
  </div>
);
