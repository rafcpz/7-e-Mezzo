// How a card looks, and only that: rules, saving and network know nothing but suit and value. A skin
// is a preference of one phone (`settings.cardSkin`); it may replace any drawing, also with an image.
import type { ReactNode } from 'react';
import type { Card } from './deck';

export interface SkinColors {
  paper: string;
  edge: string;
  ink: string;
  red: string;
  yellow: string;
  blue: string;
  green: string;
  skin: string;
  white: string;
  brown: string;
}

export interface CardSkin {
  id: string;
  name: string;
  colors: SkinColors;
  line: number; // outline width, 0 = none
  corners: boolean; // the value in the corners, ½ on the figures, a star on the matta
  back: { drawing: 'lattice' };
  /** A drawing in the card's 100×166 units, or the URL of an image; null keeps the common one. */
  replace?: (card: Card | 'back') => ReactNode | string | null;
}

// A new skin is also added to the ids settings.ts accepts
export const SKINS: Record<string, CardSkin> = {
  gioco: {
    id: 'gioco',
    name: 'Da gioco',
    colors: {
      paper: '#FFFDF6',
      edge: '#D9D3C2',
      ink: '#1D2430',
      red: '#D6322B',
      yellow: '#F5B921',
      blue: '#1F6FB8',
      green: '#2E8B4A',
      skin: '#F6CFA8',
      white: '#FFFFFF',
      brown: '#8A5228',
    },
    line: 0.95,
    corners: true,
    back: { drawing: 'lattice' },
  },
};

export const skinOf = (id: string): CardSkin => (Object.prototype.hasOwnProperty.call(SKINS, id) ? SKINS[id] : SKINS.gioco);
