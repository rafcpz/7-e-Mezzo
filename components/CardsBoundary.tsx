import React from 'react';
import { Button } from './Button';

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
        <Button className="mx-auto" onClick={() => location.reload()}>Ricarica</Button>
      </div>
    );
  }
}
