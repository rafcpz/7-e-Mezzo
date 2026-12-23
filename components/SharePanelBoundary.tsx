import React from 'react';

interface Props {
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
  message?: string;
}

const btn = 'min-h-[44px] px-4 rounded-xl font-semibold';

// The share panel (and the choice of the deck) is downloaded on demand: without a network the download fails, and an error nobody
// catches would blank the whole app. Here it stays a message over the game.
export class SharePanelBoundary extends React.Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="fixed inset-0 z-40 bg-black/60 flex items-end sm:items-center justify-center" onClick={this.props.onClose}>
        <div
          role="dialog"
          aria-label={this.props.title ?? 'Condividi partita'}
          className="w-full max-w-[440px] rounded-t-3xl sm:rounded-3xl bg-felt-deep text-felt-text shadow-2xl p-5"
          onClick={e => e.stopPropagation()}
        >
          <p className="text-sm text-felt-soft">
            {this.props.message ?? 'Non riesco ad aprire la condivisione. Controlla la connessione e ricarica la pagina: la partita è salvata.'}
          </p>
          <div className="mt-4 flex gap-3 justify-end">
            <button onClick={this.props.onClose} className={`${btn} text-felt-soft ring-1 ring-white/20`}>Chiudi</button>
            <button onClick={() => location.reload()} className={`${btn} bg-gold text-ink`}>Ricarica</button>
          </div>
        </div>
      </div>
    );
  }
}
