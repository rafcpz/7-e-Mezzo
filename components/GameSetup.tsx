import React, { useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { ArrowDown, ArrowUp, Check, ChevronRight, Plus, Smartphone, User, X } from 'lucide-react';
import { formatAmountInput, formatEuro, parseAmount, validateAmount } from '../balances';
import type { GameRules } from '../types';
import { loadSettings, saveSettings, type DeckChoice } from '../settings';
import { syncAvailable } from '../sync/syncConfig';
import { SETUP_DEFAULT_RULES, type Seat } from '../gameState';
import { cryptoInt } from '../carte/deck';
import {
  addBot, addPerson, chooseMe, moveRow, peopleIn, renameClashingBots, rowName, sameNameIds, soloRows, tableRows, toSaved, toSeats, visibleRows,
  type Row, type SetupMode,
} from '../setupSeats';
import { BotMark } from './BotMark';
import { Button } from './Button';
import { InstallApp } from './InstallApp';
import { ANTE_PRESETS, RulesForm } from './RulesForm';
import { Sheet } from './Sheet';

interface GameSetupProps {
  onStartGame: (seats: Seat[], ante: number, rules: GameRules, deck: DeckChoice, me: number | null) => void; // `me`: the seat of whoever plays on this phone
}

/** Two cards, one over the other. */
const CardsIcon: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.5" y="6" width="10" height="14" rx="2" transform="rotate(-10 8.5 13)" />
    <path d="M13 5.2l4.6.9a2 2 0 0 1 1.6 2.3l-1.7 9.2a2 2 0 0 1-1.7 1.6" />
  </svg>
);

const MODES: Array<{ value: SetupMode; label: string; note: string; Icon: React.ComponentType<{ size?: number }> }> = [
  { value: 'nostro', label: 'Ho un mazzo di carte', note: "Le carte sono le vostre, l'app tiene il piatto e i conti.", Icon: CardsIcon },
  { value: 'app', label: 'Uso le carte in app', note: 'Ognuno vede le sue carte sul proprio telefono.', Icon: Smartphone },
  { value: 'solo', label: 'Gioco da solo', note: "Tu contro i giocatori dell'app, anche offline.", Icon: User },
];

/** One tab stop, and the arrows move the choice, as radios do. */
const ModeChoice: React.FC<{ mode: SetupMode; onChoose: (mode: SetupMode) => void }> = ({ mode, onChoose }) => (
  <div>
    <div
      role="radiogroup"
      aria-label="Come si gioca"
      className="grid grid-cols-3 gap-2"
      onKeyDown={e => {
        const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!dir) return;
        e.preventDefault();
        const i = (MODES.findIndex(m => m.value === mode) + dir + MODES.length) % MODES.length;
        onChoose(MODES[i].value);
        e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[i].focus();
      }}
    >
      {MODES.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={mode === value}
          tabIndex={mode === value ? 0 : -1}
          aria-describedby={mode === value ? 'come-si-gioca' : undefined}
          onClick={() => onChoose(value)}
          className={`flex min-h-[78px] min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 pt-2.5 pb-1.5 text-sm font-bold leading-tight md:min-h-[56px] md:flex-row md:justify-center md:gap-2 md:py-0 md:text-base ${mode === value ? 'bg-gold text-ink' : 'bg-felt-dark text-white hover:bg-felt-deep'}`}
        >
          <Icon size={22} />
          <span className="text-balance">{label}</span>
        </button>
      ))}
    </div>
    <p id="come-si-gioca" className="mt-3 text-center text-body leading-snug text-balance text-felt-text">{MODES.find(m => m.value === mode)!.note}</p>
  </div>
);

// Where two columns fit the rules are always in view: the same condition as .setup-columns in index.css
const WIDE = '(min-width: 768px), (orientation: landscape) and (min-width: 560px) and (max-height: 560px)';
const watchWide = (changed: () => void) => {
  const query = matchMedia(WIDE);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

const iconButton = 'grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent';
const addButton = 'flex min-h-[48px] flex-1 items-center gap-1.5 rounded-lg text-body font-semibold text-white';

export const GameSetup: React.FC<GameSetupProps> = ({ onStartGame }) => {
  // What the last game used, proposed again (read once when the setup opens)
  const [last] = useState(() => loadSettings().lastGame);
  const [mode, setMode] = useState<SetupMode>(last?.alone ? 'solo' : last?.deck ?? 'nostro');
  // The two tables do not mix: who plays alone finds the friends' names again the next time they are over
  const [table, setTable] = useState<Row[]>(() => tableRows(last?.table, cryptoInt));
  const [solo, setSolo] = useState<Row[]>(() => soloRows(last?.solo, cryptoInt));
  const [ante, setAnte] = useState(() => formatAmountInput(last?.ante ?? ANTE_PRESETS[0]));
  const [rules, setRules] = useState<GameRules>(last?.rules ?? SETUP_DEFAULT_RULES);
  const [reordering, setReordering] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [choosingMe, setChoosingMe] = useState(false);
  const wide = useSyncExternalStore(watchWide, () => matchMedia(WIDE).matches);
  // The app's cards travel to the other people's phones: without sharing only one person can play with them
  const [canShare] = useState(() => syncAvailable());
  const list = useRef<HTMLDivElement>(null);

  const [all, setAll] = mode === 'solo' ? [solo, setSolo] : [table, setTable];
  const rows = visibleRows(all, mode);
  const sameName = sameNameIds(rows);
  const people = peopleIn(rows);

  const anteValue = parseAmount(ante);
  const anteError =
    validateAmount(ante) ??
    (isNaN(anteValue) || anteValue <= 0 ? "L'imposta deve essere maggiore di zero" : null);
  const seatsError =
    rows.length < 2 ? (mode === 'solo' ? 'Serve almeno un avversario.' : 'Serve almeno un altro giocatore.')
    : people === 0 ? 'Serve almeno una persona.'
    : sameName.length > 0 ? "C'è già un giocatore con questo nome."
    : mode === 'app' && people > 1 && !canShare ? "Qui con le carte dell'app può giocare una persona sola: scegli «Gioco da solo»."
    : null;

  const choose = (next: SetupMode) => {
    if (next === mode) return;
    if (next === 'app') setTable(t => renameClashingBots(t, cryptoInt));
    setMode(next);
    setReordering(false);
  };

  const rename = (id: number, name: string) => setAll(all.map(r => (r.id === id ? { ...r, name } : r)));

  const newPerson = () => {
    // Drawn at once, still inside the tap: only so an iPhone opens the keyboard
    flushSync(() => { setAll(addPerson(all)); setReordering(false); });
    const fields = list.current!.querySelectorAll('input');
    fields[fields.length - 1].focus();
  };

  const move = (id: number, dir: -1 | 1) => {
    flushSync(() => setAll(moveRow(all, mode, id, dir)));
    // The row has moved in the page, which takes the focus away from its arrows; the last arrow is off at the end
    const arrows = [...list.current!.querySelectorAll<HTMLButtonElement>(`[data-row="${id}"] [data-dir]`)];
    (arrows.find(b => b.dataset.dir === String(dir) && !b.disabled) ?? arrows.find(b => !b.disabled))?.focus();
  };

  const start = () => {
    if (seatsError || anteError) return;
    const deck: DeckChoice = mode === 'nostro' ? 'nostro' : 'app';
    const alone = deck === 'app' && people === 1;
    // Before the game is on screen, which reads the settings once
    saveSettings({
      ...loadSettings(),
      lastGame: {
        ante: anteValue, rules, deck,
        table: alone ? last?.table : toSaved(rows),
        solo: alone ? toSaved(rows) : last?.solo,
        ...(alone ? { alone } : {}),
      },
    });
    // One person against the app's players: this phone is theirs
    const me = rows.findIndex(r => (alone ? !r.bot : r.me));
    onStartGame(toSeats(rows), anteValue, rules, deck, me === -1 ? null : me);
  };

  const rulesForm = <RulesForm ante={ante} onAnte={setAnte} anteError={anteError} rules={rules} onRules={setRules} cards={mode !== 'nostro'} />;
  const problem = seatsError ?? (wide ? null : anteError);
  const giri = rules.giriPerDealer;
  // Alone against the app's players there is nobody else it could be
  const holder = rows.find(r => (mode === 'app' && people === 1 ? !r.bot : r.me));

  return (
    <div className="setup flex min-h-screen flex-col">
      <div className="setup-wrap mx-auto flex w-full flex-col gap-3 px-4 pt-3 pb-2">
        <h1 className="text-center font-display text-[42px] leading-tight font-bold text-white [@media(max-height:620px)]:text-3xl">7 e Mezzo</h1>
        <ModeChoice mode={mode} onChoose={choose} />

        <div className="setup-columns">
          <section className="setup-players min-w-0 rounded-2xl bg-felt-deep py-1.5 pr-1 pl-3.5 text-felt-text shadow-xl">
            <div className="flex min-h-[44px] items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Chi gioca</h2>
              {rows.length > 1 && (
                <button type="button" onClick={() => setReordering(!reordering)} className="min-h-[44px] rounded-lg px-3 text-body font-semibold text-felt-soft hover:text-white">
                  {reordering ? 'Fatto' : 'Riordina'}
                </button>
              )}
            </div>
            <div ref={list}>
              {rows.map((row, i) => {
                const name = rowName(row);
                const alone = mode === 'solo' && !row.bot;
                const tag = [(alone || (mode !== 'solo' && row === holder)) && 'tu', i === 0 && 'matta'].filter(Boolean).join(' · ');
                const clash = sameName.includes(row.id);
                return (
                  <div key={row.id} data-row={row.id} className="flex min-h-[48px] items-center border-t border-white/10">
                    <span aria-hidden="true" className="min-w-5 shrink-0 pr-1 text-body font-semibold tabular-nums text-felt-faint">{i + 1}</span>
                    {row.bot && <BotMark size={18} className="mr-0.5 text-felt-soft" />}
                    <input
                      type="text"
                      value={row.name}
                      placeholder={name}
                      aria-label={`Nome del giocatore ${i + 1}`}
                      aria-invalid={clash}
                      aria-describedby={clash ? 'problema' : undefined}
                      autoComplete="off"
                      autoCapitalize="words"
                      enterKeyHint={i === rows.length - 1 ? 'done' : 'next'}
                      onChange={e => rename(row.id, e.target.value)}
                      onKeyDown={e => {
                        if (e.key !== 'Enter') return;
                        const next = list.current!.querySelectorAll('input')[i + 1];
                        if (next) next.focus(); else e.currentTarget.blur();
                      }}
                      className={`h-11 min-w-0 flex-1 rounded-lg px-1.5 text-lead font-semibold text-ellipsis text-white outline-none placeholder:text-felt-faint focus:ring-2 focus:ring-gold-text focus:ring-inset ${
                        row.name ? '' : 'bg-black/35'} ${clash ? 'ring-2 ring-loss ring-inset' : ''}`}
                    />
                    {tag && <span className={`ml-1.5 shrink-0 text-sm text-gold-text ${alone && !reordering ? 'mr-3.5' : 'mr-1.5'}`}>{tag}</span>}
                    {reordering ? (
                      <>
                        <button type="button" data-dir="-1" disabled={i === 0} onClick={() => move(row.id, -1)} aria-label={`Sposta su ${name}`} className={`${iconButton} text-white`}><ArrowUp size={20} /></button>
                        <button type="button" data-dir="1" disabled={i === rows.length - 1} onClick={() => move(row.id, 1)} aria-label={`Sposta giù ${name}`} className={`${iconButton} text-white`}><ArrowDown size={20} /></button>
                      </>
                    ) : !alone && (
                      <button type="button" onClick={() => setAll(all.filter(r => r.id !== row.id))} aria-label={`Rimuovi ${name}`} className={`${iconButton} text-felt-faint hover:text-white`}><X size={18} /></button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex border-t border-white/10">
              {mode !== 'solo' && (
                <button type="button" onClick={newPerson} aria-label="Aggiungi un giocatore" className={addButton}><Plus size={18} aria-hidden="true" />Giocatore</button>
              )}
              {mode !== 'nostro' && (
                <button type="button" onClick={() => setAll(addBot(all, cryptoInt))} aria-label="Aggiungi un avversario dell'app" className={addButton}><Plus size={18} aria-hidden="true" />Avversario dell'app</button>
              )}
            </div>
            {mode !== 'solo' && (
              <button type="button" aria-haspopup="dialog" onClick={() => setChoosingMe(true)} className="flex min-h-[48px] w-full items-center justify-between gap-3 border-t border-white/10 pr-2.5 text-left text-body font-semibold text-white">
                <span className="shrink-0">Su questo telefono gioca</span>
                <span className="flex min-w-0 items-center gap-1 text-gold-text"><span className="truncate">{holder ? rowName(holder) : 'nessuno'}</span><ChevronRight size={18} aria-hidden="true" className="shrink-0" /></span>
              </button>
            )}
          </section>

          {wide && (
            <section className="min-w-0 rounded-2xl bg-felt-deep px-5 pt-1.5 pb-5 text-felt-text shadow-xl">
              <h2 className="mb-2 flex min-h-[44px] items-center font-display text-xl font-bold text-white">Regole della partita</h2>
              {rulesForm}
            </section>
          )}
        </div>
        <InstallApp />
      </div>

      <div className="setup-footer">
        <div className="setup-wrap mx-auto w-full px-4 pt-1">
          {!wide && (
            <button type="button" aria-haspopup="dialog" onClick={() => setRulesOpen(true)} className="flex min-h-[58px] w-full items-center justify-between gap-3 rounded-lg text-left">
              <span>
                <span className="block text-body font-semibold text-white">
                  Imposta {anteError ? 'da correggere' : formatEuro(anteValue)} · {giri === null ? 'giri senza limite' : `${giri} ${giri === 1 ? 'giro' : 'giri'} per matta`}
                </span>
                <span className="block text-sm text-felt-muted [@media(max-height:560px)]:hidden">{rules.allowAllInFirstGiro ? 'Al primo giro si può chiamare «banco»' : 'Al primo giro non si chiama «banco»'}</span>
              </span>
              <span className="shrink-0 text-body font-semibold text-gold-text">Cambia</span>
            </button>
          )}
          {problem && <p id="problema" role="alert" className="py-1.5 text-center text-body leading-snug text-loss">{problem}</p>}
          <Button size="lg" onClick={start} disabled={!!seatsError || !!anteError} className="setup-start w-full">Inizia partita</Button>
        </div>
      </div>

      {choosingMe && (
        <Sheet title="Chi gioca su questo telefono?" onClose={() => setChoosingMe(false)}>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
            {[...rows.filter(r => !r.bot).map(r => ({ id: r.id as number | null, name: rowName(r) })), { id: null, name: 'Nessuno: fa solo da tavolo' }].map(({ id, name }) => {
              const chosen = (holder?.id ?? null) === id;
              return (
                <button key={id} type="button" aria-pressed={chosen} data-autofocus={chosen || undefined} onClick={() => { setTable(chooseMe(table, id)); setChoosingMe(false); }} className="flex min-h-[52px] w-full items-center justify-between gap-3 border-t border-white/10 text-left text-lead font-semibold text-white">
                  <span className="min-w-0 truncate">{name}</span>
                  {chosen && <Check size={20} aria-hidden="true" className="shrink-0 text-gold" />}
                </button>
              );
            })}
          </div>
        </Sheet>
      )}

      {rulesOpen && !wide && (
        <Sheet title="Regole della partita" onClose={() => setRulesOpen(false)}>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-4">
            {rulesForm}
            <Button size="lg" onClick={() => setRulesOpen(false)} className="mt-5 w-full">Fatto</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
};
