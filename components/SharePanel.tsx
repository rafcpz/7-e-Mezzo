import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { HostStatus } from '../sync/hostSync';
import { watchUrl } from '../sync/room';
import { viewersText } from '../sync/viewersText';
import { PrivacyLink } from './PrivacyLink';
import { QrCode } from './QrCode';

interface Props {
  roomId: string | null;
  status: 'off' | HostStatus;
  viewers: number | null; // connected phones; null when not known
  cards?: boolean; // the app deals: the cards travel too, and bets need no confirmation
  onStart: () => void;
  onStop: () => void;
  onClose: () => void;
}

const STATUS_TEXT: Record<HostStatus, string> = {
  live: 'In diretta',
  starting: 'Collegamento in corso…',
  offline: 'Sei senza rete: chi partecipa non si aggiorna. La partita continua lo stesso',
  error: 'Non riesco a pubblicare: la partita continua lo stesso',
};

const btn = 'min-h-[44px] px-4 rounded-xl font-semibold';

export const SharePanel: React.FC<Props> = ({ roomId, status, viewers, cards = false, onStart, onStop, onClose }) => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(t);
  }, [copied]);

  const on = status !== 'off' && roomId !== null;
  const link = on ? watchUrl(roomId, new URL(import.meta.env.BASE_URL, location.origin).href) : '';
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // clipboard refused: the link is in the field, selectable by hand
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'Sette e mezzo', url: link });
    } catch {
      // closed by the user or not possible
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/60 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Condividi partita"
        className="w-full max-w-[440px] max-h-[calc(100dvh-24px)] sm:max-h-[80vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-felt-deep text-felt-text shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h3 className="font-display text-xl text-white">Condividi partita</h3>
          <button onClick={onClose} aria-label="Chiudi" className="min-w-[44px] min-h-[44px] flex items-center justify-center text-felt-soft"><X size={20} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
          {!on ? (
            <>
              <p className="text-sm text-felt-soft">
                I nomi e i saldi di questa partita verranno inviati a Google Firebase finché condividi. Chiunque abbia il link può vederli. Si cancellano con «Smetti di condividere» o «Esci»; se chiudi l'app senza farlo, restano online finché non vengono cancellati. {cards ? 'Anche le carte passano da Google Firebase.' : 'Chi ha il link può anche proporre puntate: le confermi sempre tu.'}
              </p>
              <PrivacyLink className="-ml-3 mt-1" />
              <div className="mt-3 flex gap-3 justify-end">
                <button onClick={onClose} className={`${btn} text-felt-soft ring-1 ring-white/20`}>Annulla</button>
                <button onClick={onStart} className={`${btn} bg-gold text-ink`}>Condividi</button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <input
                readOnly
                aria-label="Link alla partita"
                value={link}
                onFocus={e => e.currentTarget.select()}
                className="w-full min-h-[44px] rounded-xl bg-black/30 px-3 text-sm text-felt-text"
              />
              <div className="flex flex-wrap justify-center gap-3">
                <button onClick={copy} className={`${btn} bg-gold text-ink`}>Copia il link</button>
                {canShare && <button onClick={share} className={`${btn} text-felt-text ring-1 ring-white/20`}>Condividi…</button>}
              </div>
              <p role="status" className="text-sm h-5">{copied ? 'Copiato' : ''}</p>
              <div className="rounded-xl bg-white p-1">
                <QrCode text={link} size={200} />
              </div>
              <div className="text-sm text-felt-soft text-center">
                <p role="status" data-testid="share-status">{STATUS_TEXT[status as HostStatus]}</p>
                {viewers !== null && <p data-testid="viewer-count">{viewersText(viewers)}</p>}
              </div>
              <button onClick={onStop} className={`${btn} text-loss ring-1 ring-white/20`}>Smetti di condividere</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
