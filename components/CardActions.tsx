// «Carta» or «Sto», once the bet is made, and «Brucia il 4» for who has one. The same on both phones.
import React from 'react';
import { haptic } from '../haptics';
import { BurnKey } from './BurnKey';
import { Button } from './Button';

interface Props {
  sound: boolean;
  disabled?: boolean; // the last tap is still on its way, or it could not go
  onCard: () => void;
  onStand: () => void;
  onBurn?: () => void; // there is a 4 that can be burned
}

/** None is the one to press: they look the same. */
export const CardActions: React.FC<Props> = ({ sound, disabled = false, onCard, onStand, onBurn }) => (
  <div className={`card-actions grid gap-2 ${onBurn ? 'grid-cols-3' : 'grid-cols-2'}`}>
    <Button size="lg" className="move-btn" disabled={disabled} onClick={() => { haptic(14, sound); onCard(); }}>Carta</Button>
    <Button size="lg" className="move-btn" disabled={disabled} onClick={() => { haptic(14, sound); onStand(); }}>Sto</Button>
    {onBurn && <BurnKey size="lg" className="move-btn px-1!" sound={sound} disabled={disabled} onBurn={onBurn} />}
  </div>
);
