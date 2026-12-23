// The players the app moves: their names and their secret characters. A character is known to nobody:
// it lives in SavedGame.bots only, never in GameState, a log, the snapshot or the page.
import type { Player } from '../types';
import type { RandomInt } from './deck';

export const BOT_STYLES = ['prudente', 'equilibrato', 'spericolato'] as const;
export type BotStyle = (typeof BOT_STYLES)[number];

export const drawStyle = (random: RandomInt): BotStyle => BOT_STYLES[random(BOT_STYLES.length)];

/** A character for each app player: the saved one when it is good, or a new one, whatever the others have. */
export function drawStyles(players: Player[], saved: unknown, random: RandomInt): Record<string, BotStyle> {
  const known = (typeof saved === 'object' && saved !== null ? saved : {}) as Record<string, unknown>;
  return Object.fromEntries(
    players.filter((p) => p.bot).map((p) => {
      const style = BOT_STYLES.find((s) => s === known[p.id]);
      return [p.id, style ?? drawStyle(random)];
    }),
  );
}

export const BOT_NAMES = [
  'Gino', 'Pina', 'Rosa', 'Nando', 'Ines', 'Tullio', 'Elvira', 'Osvaldo', 'Norma', 'Ettore', 'Lina', 'Amedeo', 'Dora', 'Remo', 'Ada', 'Ugo',
];

/** A name nobody at the table has. */
export function freeBotName(taken: string[], random: RandomInt): string {
  const used = new Set(taken.map((name) => name.trim().toLowerCase()));
  for (let round = 1; ; round++) {
    const free = BOT_NAMES.map((name) => (round === 1 ? name : `${name} ${round}`)).filter((name) => !used.has(name.toLowerCase()));
    if (free.length > 0) return free[random(free.length)];
  }
}
