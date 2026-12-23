import React from 'react';

// The cards are downloaded on demand: without a network the download fails, and an error nobody
// catches would blank the whole app. Here it stays a message in their place.
export class CardsBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="hand-controls card-controls mt-auto flex flex-col justify-center text-center">
        <p className="text-felt-text">Non riesco a caricare le carte. Controlla la connessione e ricarica la pagina: la partita è salvata.</p>
        <button type="button" onClick={() => location.reload()} className="mx-auto min-h-[48px] rounded-2xl bg-porcelain px-6 font-bold text-ink">Ricarica</button>
      </div>
    );
  }
}
