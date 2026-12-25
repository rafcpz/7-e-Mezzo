// The menu of the table phone: everything that is not the hand being played.
import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { GameRules } from '../types';
import { endText } from '../stats';
import { formatEuro } from '../balances';
import type { TableLight } from '../settings';
import { Button } from './Button';
import { Sheet } from './Sheet';

const row = 'flex min-h-[52px] w-full items-center justify-between gap-3 text-left text-lead font-semibold text-white';

/** A line that opens something else; `now` is how that stands. */
export const MenuItem: React.FC<{ now?: string; onClick: () => void; children: React.ReactNode }> = ({ now, onClick, children }) => (
  <button type="button" className={`${row} border-t border-white/10`} onClick={onClick}>
    <span className="shrink-0">{children}</span>
    <span className="flex min-w-0 items-center gap-1.5 text-body font-normal text-felt-soft">
      {now && <> <span className="truncate">{now}</span></>}
      <ChevronRight size={18} aria-hidden="true" className="shrink-0" />
    </span>
  </button>
);

const Switch: React.FC<{ on: boolean; onClick: () => void; children: string }> = ({ on, onClick, children }) => (
  <button type="button" role="switch" aria-checked={on} className={row} onClick={onClick}>
    {children}
    <span aria-hidden="true" className={`relative h-7 w-[46px] shrink-0 rounded-full transition-colors ${on ? 'bg-gold' : 'bg-felt-dark'}`}>
      <span className={`absolute top-[3px] left-[3px] h-[22px] w-[22px] rounded-full bg-porcelain transition-transform ${on ? 'translate-x-[18px]' : ''}`} />
    </span>
  </button>
);

interface Props {
  sound: boolean;
  onSound: () => void;
  animated: boolean;
  onAnimated: () => void;
  light: TableLight | null; // null while there is no lamp to choose
  onLight: (light: TableLight) => void;
  ante: number;
  rules: GameRules;
  cards: boolean; // the app deals
  onEnd: () => void;
  onClose: () => void;
  children: React.ReactNode; // the lines that open something
}

export const GameMenu: React.FC<Props> = ({ sound, onSound, animated, onAnimated, light, onLight, ante, rules, cards, onEnd, onClose, children }) => {
  const giri = rules.giriPerDealer;
  return (
    <Sheet title="Menu" closeLabel="Chiudi il menu" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {children}
        {/* The menu stays open, so the switch is seen to move */}
        <div className="flex gap-7 border-t border-white/10">
          <Switch on={sound} onClick={onSound}>Suoni</Switch>
          <Switch on={animated} onClick={onAnimated}>Animazioni</Switch>
        </div>
        {light && (
          <div role="radiogroup" aria-label="Luce del tavolo" className="grid grid-cols-2 gap-2 border-t border-white/10 py-2">
            {([['alogena', 'Lampada alogena'], ['diffusa', 'Luce diffusa']] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={light === value}
                onClick={() => onLight(value)}
                className={`min-h-[44px] rounded-xl px-1 text-body font-semibold ${light === value ? 'bg-gold text-ink' : 'bg-felt-dark text-white'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="border-t border-white/10 py-3 text-body leading-snug text-felt-soft">
          <h4 className="font-bold text-white">Regole della partita</h4>
          <p>Imposta {formatEuro(ante)} · {giri === null ? 'giri senza limite' : `${giri} ${giri === 1 ? 'giro' : 'giri'} per matta`}</p>
          <p>{rules.allowAllInFirstGiro ? 'Al primo giro si può chiamare «banco»' : 'Al primo giro non si chiama «banco»'}</p>
          {cards && rules.burnFours && <p>I 4 si possono bruciare</p>}
          {!cards && rules.freeBank && <p>Si può chiamare il «banco senza pagare»</p>}
          <p>{endText(rules)}</p>
        </div>
        <Button variant="end" className="w-full" onClick={onEnd}>Chiudi la serata</Button>
      </div>
    </Sheet>
  );
};
