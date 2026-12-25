// «Brucia il 4». On the central phone it is there only while the covered card is held down, so it is also
// reached without letting go: by sliding onto it (`burnKeyAt`) or with another finger, whose tap makes no click.
import React from 'react';
import { haptic } from '../haptics';
import { Button } from './Button';

interface Props extends Pick<React.ComponentProps<typeof Button>, 'variant' | 'size' | 'className' | 'disabled'> {
  sound: boolean;
  onBurn: () => void;
}

export const BurnKey: React.FC<Props> = ({ sound, onBurn, disabled, ...look }) => {
  const burn = () => { haptic(14, sound); onBurn(); };
  return <Button {...look} disabled={disabled} data-burn="" onPointerDown={e => { if (!e.isPrimary && !disabled) burn(); }} onClick={burn}>Brucia il 4</Button>;
};

/** The key under a finger that has just been lifted. */
export const burnKeyAt = (x: number, y: number): HTMLButtonElement | null =>
  document.elementFromPoint(x, y)?.closest<HTMLButtonElement>('[data-burn]:not(:disabled)') ?? null;
