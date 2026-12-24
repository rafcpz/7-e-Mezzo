import React from 'react';
import { Button } from './Button';
import { Sheet } from './Sheet';

interface Props {
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
  message?: string;
}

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
      <Sheet title={this.props.title ?? 'Condividi partita'} bare onClose={this.props.onClose}>
        <div className="p-5">
          <p className="text-sm text-felt-soft">
            {this.props.message ?? 'Non riesco ad aprire la condivisione. Controlla la connessione e ricarica la pagina: la partita è salvata.'}
          </p>
          <div className="mt-4 flex gap-3 justify-end">
            <Button variant="secondary" size="sm" onClick={this.props.onClose}>Chiudi</Button>
            <Button size="sm" onClick={() => location.reload()}>Ricarica</Button>
          </div>
        </div>
      </Sheet>
    );
  }
}
