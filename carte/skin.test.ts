import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { cardName, FULL_DECK, type Card } from './deck';
import { PlayingCard } from './PlayingCard';
import { SKINS, skinOf, type CardSkin } from './skin';

const draw = (card: Card | null, skin: CardSkin = skinOf('gioco'), label?: string) =>
  renderToStaticMarkup(createElement(PlayingCard, { card, skin, label }));

describe('the drawn deck', () => {
  it('draws the 40 cards, all different, each with its name', () => {
    const all = FULL_DECK.map((c) => draw(c));
    expect(new Set(all.map((s) => s.replace(/aria-label="[^"]*"/, ''))).size).toBe(40);
    FULL_DECK.forEach((c, i) => {
      expect(all[i]).toContain('role="img"');
      expect(all[i]).toContain(`aria-label="${cardName(c)}"`);
      expect(all[i]).toContain('viewBox="0 0 100 166"');
    });
  });

  it('draws a covered card as one back that says nothing of the card', () => {
    const back = draw(null);
    expect(back).toContain('aria-label="Carta coperta"');
    expect(back).toBe(draw(null));
    expect(draw(null, undefined, 'La tua carta')).toContain('aria-label="La tua carta"');
  });

  it('has nothing that clashes when many cards are on the page, and no filters', () => {
    for (const c of [...FULL_DECK, null]) {
      expect(draw(c)).not.toMatch(/ id="/);
      expect(draw(c)).not.toContain('filter');
    }
  });

  it('writes the value in the corners: ½ on the figures, a star on the matta', () => {
    expect(draw('coppe-5').match(/>5<\/text>/g)).toHaveLength(2);
    expect(draw('spade-9').match(/>½<\/text>/g)).toHaveLength(2);
    expect(draw('denari-7')).toContain('data-star');
    expect(draw('coppe-7')).not.toContain('data-star');
  });
});

describe('skins', () => {
  it('falls back to «Da gioco»', () => {
    expect(skinOf('boh')).toBe(SKINS.gioco);
    expect(skinOf('toString')).toBe(SKINS.gioco);
    expect(SKINS.gioco).toMatchObject({ id: 'gioco', name: 'Da gioco', corners: true });
  });

  it('can replace a drawing or the back, and leaves the others as they are', () => {
    const own: CardSkin = {
      ...SKINS.gioco,
      replace: (c) => (c === 'coppe-1' ? 'https://example.com/a.png' : c === 'back' ? createElement('circle', { r: 7 }) : null),
    };
    expect(draw('coppe-1', own)).toMatch(/<image [^>]*href="https:\/\/example.com\/a.png"/);
    expect(draw('coppe-1', own)).toContain('aria-label="Asso di coppe"');
    expect(draw(null, own)).toContain('<circle r="7"');
    expect(draw('coppe-2', own)).toBe(draw('coppe-2'));
  });
});
