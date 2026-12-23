import type { CardArt } from '../skin';
import { drawBack } from './back';
import { drawFigure } from './figures';
import { drawPips } from './pips';

export const napoletane: CardArt = {
  face: (suit, rank, k) => (rank > 7 ? drawFigure(suit, rank, k) : drawPips(suit, rank, k)),
  back: drawBack,
};
