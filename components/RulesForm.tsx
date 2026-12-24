// The rules of the game to start: in a panel on a phone, open beside the players where there is room.
import React from 'react';
import { formatAmountInput, formatEuro } from '../balances';
import type { GameRules } from '../types';
import { endText } from '../stats';

export const ANTE_PRESETS = [0.2, 0.5, 1];
const GIRI_OPTIONS: (number | null)[] = [1, 2, 3, 4, null];

interface Props {
  ante: string;                 // as chosen or typed
  onAnte: (ante: string) => void;
  anteError: string | null;
  rules: GameRules;
  onRules: (rules: GameRules) => void;
}

const heading = 'text-lead font-bold text-white';
const hint = 'mt-0.5 text-body leading-snug text-felt-soft';
const chip = (on: boolean) =>
  `min-h-[44px] min-w-[44px] rounded-full px-3.5 text-body font-semibold whitespace-nowrap ${on ? 'bg-gold text-ink' : 'bg-black/35 text-felt-text hover:bg-black/50'}`;

const Switch: React.FC<{ id: string; on: boolean; onClick: () => void; children: string }> = ({ id, on, onClick, children }) => (
  <button type="button" role="switch" aria-checked={on} aria-labelledby={`${id}-label`} onClick={onClick} className="flex min-h-[48px] w-full items-center justify-between gap-4 text-left">
    <span id={`${id}-label`} className={heading}>{children}</span>
    <span className={`flex h-8 w-[52px] shrink-0 items-center rounded-full border-2 p-0.5 ${on ? 'border-gold bg-gold' : 'border-felt-faint bg-black/35'}`}>
      <span className={`h-6 w-6 rounded-full bg-porcelain transition-transform motion-reduce:transition-none ${on ? 'translate-x-5' : ''}`} />
    </span>
  </button>
);

export const RulesForm: React.FC<Props> = ({ ante, onAnte, anteError, rules, onRules }) => {
  // A preset is written exactly so: the same amount typed by hand stays in its field, under the finger
  const [typing, setTyping] = React.useState(() => !ANTE_PRESETS.some(v => formatAmountInput(v) === ante));
  const giri = rules.giriPerDealer;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className={heading}>Imposta</h3>
        <p className={hint}>Quanto mette ognuno nel piatto a ogni nuovo mazziere.</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {ANTE_PRESETS.map(v => {
            const text = formatAmountInput(v);
            const on = !typing && ante === text;
            return (
              <button key={v} type="button" aria-pressed={on} className={chip(on)} onClick={() => { setTyping(false); onAnte(text); }}>
                {formatEuro(v)}
              </button>
            );
          })}
          <input
            type="text"
            inputMode="decimal"
            aria-label="Altra imposta in euro"
            placeholder="Altro"
            value={typing ? ante : ''}
            aria-invalid={!!anteError}
            aria-describedby={anteError ? 'errore-imposta' : undefined}
            onChange={e => {
              // Emptied, the usual ante is back
              setTyping(e.target.value !== '');
              onAnte(e.target.value || formatAmountInput(ANTE_PRESETS[0]));
            }}
            className={`min-h-[44px] w-20 flex-1 rounded-full px-3 text-center text-base font-semibold tabular-nums outline-none placeholder:text-felt-faint focus:ring-2 ${
              typing && !anteError ? 'bg-gold text-ink focus:ring-white' : 'bg-black/35 text-white focus:ring-gold-text'
            } ${anteError ? 'ring-2 ring-loss' : ''}`}
          />
        </div>
        {anteError && <p id="errore-imposta" role="alert" className="mt-2 text-body text-loss">{anteError}</p>}
      </div>

      <div>
        <h3 className={heading}>Giri per mazziere</h3>
        <p className={hint}>Quanti giri prima di passare il mazzo.</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {GIRI_OPTIONS.map(g => (
            <button
              key={g ?? 'senza-limite'}
              type="button"
              aria-pressed={rules.giriPerDealer === g}
              onClick={() => onRules({ ...rules, giriPerDealer: g })}
              className={chip(rules.giriPerDealer === g)}
            >
              {g ?? 'Senza limite'}
            </button>
          ))}
        </div>
        {giri === null && <p className="mt-2 text-body leading-snug text-felt-soft">{endText(rules)}</p>}
      </div>

      {giri !== null && (
        <div role="group" aria-labelledby="fine-label">
          <h3 id="fine-label" className={heading}>La partita finisce quando</h3>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {([[false, 'tutti hanno tenuto il banco'], [true, `tutti hanno fatto almeno ${giri === 1 ? '1 giro' : `${giri} giri`}`]] as const).map(([recoverGiri, label]) => (
              <button key={label} type="button" aria-pressed={!!rules.recoverGiri === recoverGiri} onClick={() => onRules({ ...rules, recoverGiri })} className={chip(!!rules.recoverGiri === recoverGiri)}>
                {label}
              </button>
            ))}
          </div>
          <p role="status" className="mt-2 text-body leading-snug text-felt-soft">
            {!rules.recoverGiri ? 'Chi viene sbancato ha finito il suo turno.'
              : `Chi viene sbancato riprende il banco più avanti, finché non ${giri === 1 ? "l'ha fatto" : 'li ha fatti'}.`}
          </p>
        </div>
      )}

      <Switch id="banco" on={rules.allowAllInFirstGiro} onClick={() => onRules({ ...rules, allowAllInFirstGiro: !rules.allowAllInFirstGiro })}>
        Chiamare «banco» al primo giro
      </Switch>
    </div>
  );
};
