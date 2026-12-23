import type { Suit } from '../deck';
import type { CardArt } from '../skin';
import { drawBack } from './back';
import { beside, horn, mandolin, pulcinella, vesuvius, type Emblem } from './emblems';
import { drawFigure, NAPOLETANE } from './figures';
import { drawPips } from './pips';

const BESIDE: Record<number, Record<Suit, Emblem>> = {
  8: { denari: horn, coppe: vesuvius, spade: vesuvius, bastoni: horn },
  9: { denari: vesuvius, coppe: horn, spade: horn, bastoni: vesuvius },
  10: { denari: mandolin, coppe: horn, spade: vesuvius, bastoni: mandolin },
};
const LAND = { denari: vesuvius, coppe: pulcinella, spade: horn, bastoni: mandolin };

export const napoletane: CardArt = {
  face: (suit, rank, k) => (rank > 7 ? drawFigure(suit, rank, k, { ...NAPOLETANE, beside: (s, r) => beside(BESIDE[r][s], k) }) : drawPips(suit, rank, k, LAND[suit](k))),
  back: drawBack,
};
