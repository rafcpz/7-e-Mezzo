// How a card looks, and only that: rules, saving and network know nothing but suit and value. A skin
// is a preference of one phone (`settings.cardSkin`); it may replace any drawing, also with an image.
import type { ReactNode } from 'react';
import { CARD_SKINS, type CardSkinId } from '../settings';
import { napoletane } from './art/napoletane';
import { piacentine } from './art/piacentine';
import { romagnole } from './art/romagnole';
import { siciliane } from './art/siciliane';
import { trevisane } from './art/trevisane';
import type { Card, Rank, Suit } from './deck';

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

/** The drawings of a deck, in the card's 100×166 units and in the colours it is given. */
export interface CardArt {
  face: (suit: Suit, rank: Rank, colors: SkinColors) => ReactNode;
  back: (colors: SkinColors) => ReactNode;
}

export interface CardSkin {
  id: string;
  name: string;
  colors: SkinColors;
  line: number; // outline width, 0 = none
  corners: boolean; // the value in the corners, ½ on the figures, a star on the matta
  art: CardArt;
  /** A drawing in the card's 100×166 units, or the URL of an image; null keeps the deck's own. */
  replace?: (card: Card | 'back') => ReactNode | string | null;
}

const COLORS: SkinColors = {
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
};

const LOOKS: Record<CardSkinId, Omit<CardSkin, 'id' | 'name' | 'corners'>> = {
  gioco: { colors: COLORS, line: 0.95, art: napoletane },
  romagnole: {
    colors: { ...COLORS, paper: '#FBF5E4', ink: '#2B1D14', red: '#C2391F', yellow: '#E9A820', blue: '#2D6A8F', green: '#4C7F33', brown: '#96512A' },
    line: 1.15,
    art: romagnole,
  },
  piacentine: { colors: { ...COLORS, paper: '#FFFFFF', red: '#DB2A22', yellow: '#FBD02C', blue: '#1E7CC9', green: '#1D8A48', brown: '#6E3A20' }, line: 0.95, art: piacentine },
  siciliane: {
    colors: { ...COLORS, paper: '#F7E9CE', edge: '#D8C6A2', red: '#C62B2F', yellow: '#E8A51C', blue: '#27408F', green: '#23804A', white: '#FFF8E8' },
    line: 0.95,
    art: siciliane,
  },
  trevisane: { colors: { ...COLORS, red: '#D23A22', yellow: '#F2B418', blue: '#1C5FA8', green: '#2B7A44', brown: '#8C6450' }, line: 0.95, art: trevisane },
};

// The names are in settings.ts, which the menu reads without downloading the drawings
export const SKINS = Object.fromEntries(
  CARD_SKINS.map(({ id, name }) => [id, { id, name, corners: true, ...LOOKS[id] }]),
) as Record<CardSkinId, CardSkin>;

export const skinOf = (id: string): CardSkin => (Object.prototype.hasOwnProperty.call(SKINS, id) ? SKINS[id as CardSkinId] : SKINS.gioco);
