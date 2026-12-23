import type { CardArt } from '../skin';
import { drawBack } from './back';
import { horn, mandolin, pulcinella, vesuvius } from './emblems';
import { drawFigure } from './figures';
import { drawPips } from './pips';

const LAND = { denari: vesuvius, coppe: pulcinella, spade: horn, bastoni: mandolin };

export const napoletane: CardArt = {
  face: (suit, rank, k) => (rank > 7 ? drawFigure(suit, rank, k) : drawPips(suit, rank, k, LAND[suit](k))),
  back: drawBack,
};
