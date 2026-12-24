// «Carta» or «Sto», once the bet is made; it is all the dealer ever has. The same on both phones.
import React from 'react';
import { haptic } from '../haptics';
import { Button } from './Button';

interface Props {
  sound: boolean;
  disabled?: boolean; // the last tap is still on its way, or it could not go
  onCard: () => void;
  onStand: () => void;
}

/** Neither is the one to press: they look the same. */
export const CardActions: React.FC<Props> = ({ sound, disabled = false, onCard, onStand }) => (
  <div className="card-actions grid grid-cols-2 gap-2">
    <Button size="lg" className="move-btn" disabled={disabled} onClick={() => { haptic(14, sound); onCard(); }}>Carta</Button>
    <Button size="lg" className="move-btn" disabled={disabled} onClick={() => { haptic(14, sound); onStand(); }}>Sto</Button>
  </div>
);
