import React from 'react';
import { Button } from './Button';
import { Sheet } from './Sheet';

/** With the app's cards, «Annulla» while a hand is open: it is called off, no money has moved yet. */
export const VoidDialog: React.FC<{ onCancel: () => void; onConfirm: () => void }> = ({ onCancel, onConfirm }) => (
  <Sheet title="Annullare questa mano?" bare onClose={onCancel}>
    <div className="p-5">
      <h3 className="font-display text-xl text-white">Annullare questa mano?</h3>
      <p className="mt-2 text-sm text-felt-soft">Nessun soldo si muove e le carte si danno di nuovo. Tutti leggeranno che la mano è stata annullata.</p>
      <div className="mt-4 flex justify-end gap-3">
        <Button variant="secondary" size="sm" data-autofocus onClick={onCancel}>No, si continua</Button>
        <Button variant="danger" size="sm" onClick={onConfirm}>Sì, annulla la mano</Button>
      </div>
    </div>
  </Sheet>
);
