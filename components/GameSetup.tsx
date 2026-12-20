import React, { useState } from 'react';
import { parseAmount, validateAmount } from '../balances';
import { Users, Plus, Trash2, PlayCircle, Coins, GripVertical, Edit2, Check, X } from 'lucide-react';

interface GameSetupProps {
  onStartGame: (players: string[], ante: number) => void;
}

export const GameSetup: React.FC<GameSetupProps> = ({ onStartGame }) => {
  const [names, setNames] = useState<string[]>(['Giocatore 1', 'Giocatore 2']);
  const [anteInput, setAnteInput] = useState<string>('0,20');
  const ante = parseAmount(anteInput);
  const anteError =
    validateAmount(anteInput) ??
    (isNaN(ante) || ante <= 0 ? "L'ante deve essere maggiore di zero" : null);
  const [newName, setNewName] = useState('');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  
  // State for editing
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');

  const addPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim()) {
      setNames([...names, newName.trim()]);
      setNewName('');
    }
  };

  const removePlayer = (index: number) => {
    setNames(names.filter((_, i) => i !== index));
  };

  // Edit Handlers
  const startEditing = (index: number) => {
    setEditingIndex(index);
    setEditValue(names[index]);
  };

  const saveEdit = () => {
    if (editingIndex !== null && editValue.trim()) {
      const updatedNames = [...names];
      updatedNames[editingIndex] = editValue.trim();
      setNames(updatedNames);
      setEditingIndex(null);
    } else {
      cancelEdit();
    }
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setEditValue('');
  };

  const handleStart = () => {
    if (names.length >= 2 && !anteError) {
      onStartGame(names, ante);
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
    <div className="w-full max-w-[440px] mx-auto px-4 py-6">
      <div className="text-center mb-8">
        <h1 className="font-display text-5xl font-bold text-white mb-1">7 e Mezzo</h1>
        <p className="text-[#B5D3BF] text-lg">Configurazione Tavolo</p>
      </div>

      <div className="bg-felt-deep text-[#EAF3EC] rounded-2xl shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-white/10">
          <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
            <Coins className="text-gold" />
            Puntata Iniziale (Ante)
          </h2>
          <div className="mt-4 flex flex-col gap-3">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#B5D3BF]">€</span>
              <input
                type="text"
                inputMode="decimal"
                aria-label="Ante in euro"
                value={anteInput}
                onChange={(e) => setAnteInput(e.target.value)}
                className={`w-full pl-8 pr-4 min-h-[48px] bg-black/30 rounded-xl outline-none text-lg text-white tabular-nums focus:ring-2 ${
                  anteError ? 'ring-2 ring-loss' : 'focus:ring-gold'
                }`}
              />
            </div>
            <p className="text-sm text-[#B5D3BF]">
              Ogni giocatore metterà questa somma nel piatto all'inizio del giro.
            </p>
          </div>
          {anteError && (
            <p className="text-loss text-sm mt-2 font-medium">{anteError}</p>
          )}
        </div>

        <div className="p-5">
          <div className="flex justify-between items-end mb-4">
            <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
              <Users className="text-gold" />
              Giocatori ({names.length})
            </h2>
            <span className="text-xs text-[#9DBFA9] uppercase tracking-wide font-medium">Ordine di gioco</span>
          </div>

          <form onSubmit={addPlayer} className="flex gap-2 mb-6">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome nuovo giocatore..."
              className="flex-1 px-4 min-h-[48px] bg-black/30 rounded-xl text-white placeholder:text-[#9DBFA9] outline-none focus:ring-2 focus:ring-gold min-w-0"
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

          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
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
                } ${editingIndex === idx ? 'ring-2 ring-gold' : 'cursor-move'}`}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className={`text-[#9DBFA9] ${editingIndex === idx ? 'opacity-30 cursor-not-allowed' : 'cursor-grab active:cursor-grabbing hover:text-white'}`}>
                    <GripVertical size={20} />
                  </div>
                  <span className="w-8 h-8 rounded-full bg-porcelain text-ink font-display flex flex-shrink-0 items-center justify-center text-sm font-bold select-none">
                    {idx + 1}
                  </span>
                  
                  {editingIndex === idx ? (
                    <div className="flex items-center gap-2 flex-1 mr-2 animate-[fade-in_0.2s_ease-out]">
                      <input
                        type="text"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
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
                        <span className="text-[10px] bg-gold/15 text-gold px-2 py-0.5 rounded-full font-bold uppercase tracking-wide border border-gold/40 whitespace-nowrap">
                          Primo Mazziere
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {editingIndex !== idx && (
                  <div className="flex gap-1 ml-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        startEditing(idx);
                      }}
                      className="text-[#9DBFA9] hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                      title="Modifica"
                    >
                      <Edit2 size={18} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removePlayer(idx);
                      }}
                      className="text-[#9DBFA9] hover:text-loss p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                      title="Rimuovi"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                )}
              </div>
            ))}
            {names.length === 0 && (
              <p className="text-center text-[#9DBFA9] italic py-4">Aggiungi almeno 2 giocatori per iniziare</p>
            )}
            {names.length > 0 && names.length < 2 && (
              <p className="text-center text-gold text-sm py-2">Serve almeno un altro giocatore.</p>
            )}
          </div>
          <p className="text-xs text-center text-[#9DBFA9] mt-2">
            Trascina i nomi per cambiare l'ordine dei turni.
          </p>
        </div>

        <div className="p-4 bg-black/20">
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