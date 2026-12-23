import React, { useState } from 'react';
import { formatAmountInput, formatEuro, parseAmount, validateAmount } from '../balances';
import type { GameRules } from '../types';
import { loadSettings, type DeckChoice } from '../settings';
import { syncAvailable } from '../sync/syncConfig';
import { SETUP_DEFAULT_RULES } from '../gameState';
import { isNameTaken } from '../names';
import { Users, Plus, Trash2, PlayCircle, Coins, GripVertical, Edit2, Check, X, ArrowUp, ArrowDown } from 'lucide-react';

interface GameSetupProps {
  onStartGame: (players: string[], ante: number, rules: GameRules, deck: DeckChoice) => void;
}

const ANTE_PRESETS = [0.2, 0.5, 1] as const;
const GIRI_OPTIONS: (number | null)[] = [1, 2, 3, 4, null];
const NAME_TAKEN = "C'è già un giocatore con questo nome.";

const DECKS: Array<{ value: DeckChoice; label: string; note: string }> = [
  { value: 'nostro', label: 'Con il nostro mazzo', note: "L'app tiene il piatto e i conti" },
  { value: 'app', label: "Con le carte dell'app", note: 'Serve un telefono con internet per ogni giocatore' },
];

/** One tab stop, and the arrows move the choice, as radios do. */
const DeckChoiceRow: React.FC<{ deck: DeckChoice; onChoose: (deck: DeckChoice) => void }> = ({ deck, onChoose }) => (
  <div
    role="radiogroup"
    aria-label="Con quali carte si gioca"
    className="setup-deck grid grid-cols-2 gap-2 border-b border-white/10 p-3"
    onKeyDown={e => {
      if (!e.key.startsWith('Arrow')) return;
      e.preventDefault();
      const i = DECKS.findIndex(d => d.value !== deck);
      onChoose(DECKS[i].value);
      e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[i].focus();
    }}
  >
    {DECKS.map(({ value, label, note }) => (
      <button
        key={value}
        type="button"
        role="radio"
        aria-checked={deck === value}
        tabIndex={deck === value ? 0 : -1}
        aria-describedby={`mazzo-${value}`}
        aria-label={label}
        onClick={() => onChoose(value)}
        className={`min-h-[64px] rounded-xl px-3 py-2 text-left ${deck === value ? 'bg-gold text-ink' : 'bg-black/25 text-white hover:bg-black/40'}`}
      >
        <span className="block font-bold leading-tight">{label}</span>
        <span id={`mazzo-${value}`} className={`mt-0.5 block text-[13px] leading-tight ${deck === value ? 'text-ink' : 'text-felt-soft'}`}>{note}</span>
      </button>
    ))}
  </div>
);

export const GameSetup: React.FC<GameSetupProps> = ({ onStartGame }) => {
  const [names, setNames] = useState<string[]>(['Giocatore 1', 'Giocatore 2']);
  // What the last game used, proposed again (read once when the setup opens)
  const [last] = useState(() => loadSettings().lastGame);
  const [anteInput, setAnteInput] = useState<string>(last ? formatAmountInput(last.ante) : '0,20');
  const [allowAllIn, setAllowAllIn] = useState<boolean>((last?.rules ?? SETUP_DEFAULT_RULES).allowAllInFirstGiro);
  const [giri, setGiri] = useState<number | null>((last?.rules ?? SETUP_DEFAULT_RULES).giriPerDealer);
  // The app's cards travel to the players' phones: without sharing there is nothing to choose
  const [canDeal] = useState(() => syncAvailable());
  const [deck, setDeck] = useState<DeckChoice>(canDeal && last?.deck === 'app' ? 'app' : 'nostro');
  const ante = parseAmount(anteInput);
  const anteError =
    validateAmount(anteInput) ??
    (isNaN(ante) || ante <= 0 ? "L'imposta deve essere maggiore di zero" : null);
  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  
  // State for editing
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');

  const addPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (isNameTaken(names, newName)) {
      setNameError(NAME_TAKEN);
      return;
    }
    setNames([...names, newName.trim()]);
    setNewName('');
    setNameError(null);
  };

  const removePlayer = (index: number) => {
    setNames(names.filter((_, i) => i !== index));
  };

  const movePlayer = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= names.length) return;
    const updated = [...names];
    [updated[index], updated[target]] = [updated[target], updated[index]];
    setNames(updated);
    if (editingIndex === index) setEditingIndex(target);
    else if (editingIndex === target) setEditingIndex(index);
  };

  // Edit Handlers
  const startEditing = (index: number) => {
    setEditingIndex(index);
    setEditValue(names[index]);
  };

  const saveEdit = () => {
    if (editingIndex !== null && editValue.trim()) {
      // The edit stays open, so the name can be put right
      if (isNameTaken(names, editValue, editingIndex)) {
        setNameError(NAME_TAKEN);
        return;
      }
      setNameError(null);
      const updatedNames = [...names];
      updatedNames[editingIndex] = editValue.trim();
      setNames(updatedNames);
      setEditingIndex(null);
    } else {
      cancelEdit();
    }
  };

  const cancelEdit = () => {
    setNameError(null);
    setEditingIndex(null);
    setEditValue('');
  };

  const handleStart = () => {
    if (names.length >= 2 && !anteError) {
      onStartGame(names, ante, { allowAllInFirstGiro: allowAllIn, giriPerDealer: giri }, deck);
    }
  };

  // Drag and Drop handlers
  const handleDragStart = (e: React.DragEvent, index: number) => {
    if (editingIndex !== null) {
      e.preventDefault();
      return;
    }
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    const target = e.target as HTMLElement;
    setTimeout(() => target.classList.add('opacity-50'), 0);
  };

  const handleDragEnd = (e: React.DragEvent) => {
    const target = e.target as HTMLElement;
    target.classList.remove('opacity-50');
    setDraggedIndex(null);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); 
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex) return;

    const updatedNames = [...names];
    const [movedItem] = updatedNames.splice(draggedIndex, 1);
    updatedNames.splice(targetIndex, 0, movedItem);

    setNames(updatedNames);
    setDraggedIndex(null);
  };

  return (
    <div className="setup-wrap w-full max-w-[440px] mx-auto px-4 py-6 [@media(max-height:620px)]:py-3">
      <div className="text-center mb-8 [@media(max-height:620px)]:mb-4">
        <h1 className="font-display text-5xl font-bold text-white mb-1 [@media(max-height:620px)]:text-3xl">7 e Mezzo</h1>
        <p className="text-felt-text text-lg [@media(max-height:620px)]:text-base">Configurazione Tavolo</p>
      </div>

      <div className="setup-card bg-felt-deep text-felt-text rounded-2xl shadow-2xl overflow-hidden">
        {canDeal && <DeckChoiceRow deck={deck} onChoose={setDeck} />}
        <div className="setup-players p-5">
          <div className="flex justify-between items-end mb-4">
            <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
              <Users className="text-gold" />
              Giocatori ({names.length})
            </h2>
            <span className="text-xs text-felt-faint uppercase tracking-wide font-medium">Ordine di gioco</span>
          </div>

          <form onSubmit={addPlayer} className="flex gap-2 mb-6">
            <input
              type="text"
              value={newName}
              onChange={(e) => { setNewName(e.target.value); setNameError(null); }}
              placeholder="Nome nuovo giocatore..."
              className="flex-1 px-4 min-h-[48px] bg-black/30 rounded-xl text-white placeholder:text-felt-faint outline-none focus:ring-2 focus:ring-gold min-w-0"
            />
            <button
              type="submit"
              aria-label="Aggiungi giocatore"
              disabled={!newName.trim()}
              className="bg-porcelain text-ink min-w-[48px] px-4 rounded-xl font-medium disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Plus size={24} />
            </button>
          </form>
          {nameError && <p role="alert" className="-mt-4 mb-4 text-sm text-loss">{nameError}</p>}

          <div className="space-y-2 max-h-[min(300px,38vh)] overflow-y-auto pr-2">
            {names.map((name, idx) => (
              <div
                key={idx}
                draggable={editingIndex !== idx}
                onDragStart={(e) => handleDragStart(e, idx)}
                onDragEnd={handleDragEnd}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, idx)}
                className={`flex items-center justify-between p-3 bg-black/25 border border-white/10 rounded-lg group transition-all ${
                  draggedIndex === idx ? 'opacity-40 border-dashed border-gold' : ''
                } ${editingIndex === idx ? 'ring-2 ring-inset ring-gold' : 'cursor-move'}`}
              >
                <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                  <div className={`hidden sm:block text-felt-faint ${editingIndex === idx ? 'opacity-30 cursor-not-allowed' : 'cursor-grab active:cursor-grabbing hover:text-white'}`}>
                    <GripVertical size={20} />
                  </div>
                  <span className="w-8 h-8 rounded-full bg-porcelain text-ink font-display flex shrink-0 items-center justify-center text-sm font-bold select-none">
                    {idx + 1}
                  </span>
                  
                  {editingIndex === idx ? (
                    <div className="flex items-center gap-2 flex-1 mr-2 animate-[fade-in_0.2s_ease-out]">
                      <input
                        type="text"
                        value={editValue}
                        onChange={(e) => { setEditValue(e.target.value); setNameError(null); }}
                        className="w-full px-2 min-h-[36px] bg-black/30 text-white rounded-md outline-none focus:ring-2 focus:ring-gold font-display"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveEdit();
                          if (e.key === 'Escape') cancelEdit();
                        }}
                      />
                      <button onClick={saveEdit} className="text-win hover:bg-white/10 p-1 rounded transition-colors" title="Salva">
                        <Check size={18} />
                      </button>
                      <button onClick={cancelEdit} className="text-loss hover:bg-white/10 p-1 rounded transition-colors" title="Annulla">
                        <X size={18} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-start min-w-0 flex-1">
                      <span
                        className="font-display text-white select-none truncate max-w-full cursor-text"
                        onClick={() => startEditing(idx)}
                        title="Clicca per modificare"
                      >
                        {name}
                      </span>
                      {idx === 0 && (
                        <span className="text-xs bg-gold/15 text-gold px-2 py-0.5 rounded-full font-bold uppercase tracking-wide border border-gold/40 whitespace-normal leading-tight text-left max-w-full">
                          Primo Mazziere
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {editingIndex !== idx && (
                  <div className="flex items-center gap-0.5 sm:gap-1 ml-1 sm:ml-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); movePlayer(idx, -1); }}
                      disabled={idx === 0}
                      aria-label={`Sposta su ${name}`}
                      title="Sposta su"
                      className="text-felt-faint hover:text-white p-1.5 sm:p-2 rounded-lg hover:bg-white/10 transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ArrowUp size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); movePlayer(idx, 1); }}
                      disabled={idx === names.length - 1}
                      aria-label={`Sposta giù ${name}`}
                      title="Sposta giù"
                      className="text-felt-faint hover:text-white p-1.5 sm:p-2 rounded-lg hover:bg-white/10 transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ArrowDown size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        startEditing(idx);
                      }}
                      className="text-felt-faint hover:text-white p-1.5 sm:p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                      title="Modifica"
                      aria-label={`Modifica ${name}`}
                    >
                      <Edit2 size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removePlayer(idx);
                      }}
                      className="text-felt-faint hover:text-loss p-1.5 sm:p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                      title="Rimuovi"
                      aria-label={`Rimuovi ${name}`}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                )}
              </div>
            ))}
            {names.length === 0 && (
              <p className="text-center text-felt-faint italic py-4">Aggiungi almeno 2 giocatori per iniziare</p>
            )}
            {names.length > 0 && names.length < 2 && (
              <p className="text-center text-gold text-sm py-2">Serve almeno un altro giocatore.</p>
            )}
          </div>
          <p className="text-xs text-center text-felt-faint mt-2">
            Usa le frecce (o trascina i nomi) per cambiare l'ordine dei turni.
          </p>
        </div>

        <div className="setup-ante p-5 border-t border-white/10">
          <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
            <Coins className="text-gold" />
            Impostazioni della partita
          </h2>
          <div className="mt-4 flex flex-col gap-3">
            <h3 className="text-base font-bold text-white">Imposta</h3>
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-felt-muted">€</span>
              <input
                type="text"
                inputMode="decimal"
                aria-label="Imposta in euro"
                value={anteInput}
                onChange={(e) => setAnteInput(e.target.value)}
                className={`w-full pl-8 pr-4 min-h-[48px] bg-black/30 rounded-xl outline-none text-lg text-white tabular-nums focus:ring-2 ${
                  anteError ? 'ring-2 ring-loss' : 'focus:ring-gold'
                }`}
              />
            </div>
            <div className="flex gap-2 flex-wrap">
              {ANTE_PRESETS.map((v) => {
                const label = formatAmountInput(v);
                const active = !Number.isNaN(ante) && Math.abs(ante - v) < 0.001;
                return (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAnteInput(label)}
                    className={`min-h-[36px] px-3 rounded-full text-sm font-semibold ${active ? 'bg-gold text-ink' : 'bg-black/25 text-felt-soft hover:bg-black/40'}`}
                  >
                    {formatEuro(v)}
                  </button>
                );
              })}
            </div>
            <p className="text-sm text-felt-muted">
              Ogni giocatore metterà questa somma nel piatto all'inizio del giro.
            </p>
          </div>
          {anteError && (
            <p className="text-loss text-sm mt-2 font-medium">{anteError}</p>
          )}
          <div className="mt-5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <span id="tutto-label" className="text-base font-bold text-white">Puntare tutto il banco al primo giro</span>
              <button
                type="button"
                role="switch"
                aria-checked={allowAllIn}
                aria-labelledby="tutto-label"
                onClick={() => setAllowAllIn(!allowAllIn)}
                className="flex items-center gap-2 min-h-[44px] shrink-0"
              >
                <span className="text-sm text-felt-soft w-[4.5rem] text-right">{allowAllIn ? 'Permesso' : 'Vietato'}</span>
                <span className={`relative inline-block w-11 h-6 rounded-full transition-colors ${allowAllIn ? 'bg-gold' : 'bg-black/40'}`}>
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-porcelain transition-transform ${allowAllIn ? 'translate-x-5' : ''}`} />
                </span>
              </button>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2">
            <h3 className="text-base font-bold text-white">Giri per mazziere</h3>
            <div className="flex gap-2 flex-wrap">
              {GIRI_OPTIONS.map((g) => {
                const active = giri === g;
                return (
                  <button
                    key={g ?? 'senza-limite'}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setGiri(g)}
                    className={`min-h-[36px] px-3 rounded-full text-sm font-semibold ${active ? 'bg-gold text-ink' : 'bg-black/25 text-felt-soft hover:bg-black/40'}`}
                  >
                    {g ?? 'Senza limite'}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-xs text-felt-faint mt-5">Valgono per tutta la partita.</p>
        </div>

        <div className="setup-footer p-4 bg-black/20">
          <button
            onClick={handleStart}
            disabled={names.length < 2 || editingIndex !== null || !!anteError}
            className="w-full min-h-[56px] bg-porcelain text-ink rounded-xl font-bold text-lg disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-3"
          >
            <PlayCircle size={24} />
            Inizia Partita
          </button>
        </div>
      </div>
    </div>
  );
};