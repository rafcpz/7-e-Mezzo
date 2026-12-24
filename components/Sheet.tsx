// Every panel over the game. It is a native modal <dialog>: the browser keeps the keyboard inside, gives
// the focus back to what opened it, and closes it with Escape (and with Android's back).
// It stays a child of .game-root, whose colours follow the table's light.
import React, { useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface Props {
  title: string;
  onClose: () => void;      // must take the panel away
  closeLabel?: string;
  bare?: boolean;           // no title row: the title is only its name for screen readers
  centered?: boolean;       // a question in the middle of the screen, which a tap beside it does not answer
  children: React.ReactNode;
}

/** The control marked `data-autofocus` gets the focus, or else the first one. */
export const Sheet: React.FC<Props> = ({ title, onClose, closeLabel = 'Chiudi', bare = false, centered = false, children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => dialog.close(); // still in the page here: this is what gives the focus back
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={e => { e.preventDefault(); onClose(); }}
      // Only the dimmed page around it has the dialog itself as target: its children cover the rest
      onClick={e => { if (!centered && e.target === e.currentTarget) onClose(); }}
      className={`flex max-h-[calc(100dvh-24px)] flex-col overflow-hidden bg-felt-deep text-left font-sans text-felt-text shadow-2xl backdrop:bg-black/60 animate-[fade-in_0.2s_ease-out] sm:max-h-[90vh] ${
        centered ? 'm-auto w-[calc(100%-24px)] max-w-sm rounded-3xl' : 'mx-auto mt-auto w-full max-w-[440px] rounded-t-3xl sm:mb-auto sm:rounded-3xl'
      }`}
    >
      {!bare && (
        <div className="flex shrink-0 items-center justify-between px-5 pt-4 pb-1">
          <h3 className="font-display text-2xl font-bold text-white">{title}</h3>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="grid min-h-[44px] min-w-[44px] place-items-center rounded-xl text-felt-soft"><X size={20} /></button>
        </div>
      )}
      {children}
    </dialog>
  );
};
