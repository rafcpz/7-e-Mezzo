// Who sits down, before the game: the rows of the setup. Pure, no React.
import { freeBotName } from './carte/bots';
import type { RandomInt } from './carte/deck';
import type { Seat } from './gameState';
import { isNameTaken } from './names';

/** «Ho un mazzo di carte», «Uso le carte in app», «Gioco da solo»: the last two are played with the app's cards. */
export type SetupMode = 'nostro' | 'app' | 'solo';

/** `n` is the number a person without a name goes by («Giocatore 2»); it stays theirs when the rows move.
    `me`: who plays on this phone, at most one of the people. */
export interface Row { id: number; name: string; n: number; bot?: true; me?: true }

/** What the phone remembers of the last game: the names as typed, '' for who had none. */
export interface SavedSeat { name: string; bot?: true; me?: true }

export const SOLO_OPPONENTS = 3;

export const rowName = (row: Row): string => row.name.trim() || `Giocatore ${row.n}`;
export const peopleIn = (rows: Row[]): number => rows.filter(r => !r.bot).length;

const freeId = (rows: Row[]) => Math.max(0, ...rows.map(r => r.id)) + 1;

export const addPerson = (rows: Row[], name = ''): Row[] => {
  const names = rows.map(rowName);
  let n = 1;
  while (rows.some(r => !r.bot && r.n === n) || isNameTaken(names, `Giocatore ${n}`)) n++;
  return [...rows, { id: freeId(rows), name, n }];
};

export const addBot = (rows: Row[], random: RandomInt): Row[] =>
  [...rows, { id: freeId(rows), name: freeBotName(rows.map(rowName), random), n: 0, bot: true }];

/** The app's players wait out of sight while the deck is a real one. */
export const visibleRows = (rows: Row[], mode: SetupMode): Row[] => (mode === 'nostro' ? rows.filter(r => !r.bot) : rows);

/** Swaps a row with the one before or after it among those on screen. */
export const moveRow = (rows: Row[], mode: SetupMode, id: number, dir: -1 | 1): Row[] => {
  const shown = visibleRows(rows, mode);
  const i = shown.findIndex(r => r.id === id);
  const other = shown[i + dir];
  if (i === -1 || !other) return rows;
  return rows.map(r => (r === shown[i] ? other : r === other ? shown[i] : r));
};

/** Back in sight, an app player whose name a person has taken meanwhile gets another one. */
export const renameClashingBots = (rows: Row[], random: RandomInt): Row[] =>
  rows.reduce<Row[]>((done, row, i) =>
    row.bot && isNameTaken(done.map(rowName), row.name, i)
      ? done.map((r, j) => (j === i ? { ...r, name: freeBotName(done.map(rowName), random) } : r))
      : done, rows);

/** The ids of the rows whose name is also someone else's. */
export const sameNameIds = (rows: Row[]): number[] => {
  const names = rows.map(rowName);
  return rows.filter((_, i) => isNameTaken(names, names[i], i)).map(r => r.id);
};

export const toSeats = (rows: Row[]): Seat[] => rows.map(r => (r.bot ? { name: rowName(r), bot: true } : { name: rowName(r) }));
export const toSaved = (rows: Row[]): SavedSeat[] => rows.map(r => ({ name: r.name.trim(), ...(r.bot ? { bot: true as const } : {}), ...(r.me ? { me: true as const } : {}) }));

/** «Su questo telefono gioca»: this person, or nobody. */
export const chooseMe = (rows: Row[], id: number | null): Row[] =>
  rows.map(({ me: _me, ...r }) => (r.id === id && !r.bot ? { ...r, me: true } : r));

const withMe = (rows: Row[], me: true | undefined): Row[] => (me ? chooseMe(rows, rows[rows.length - 1].id) : rows);

const fromSaved = (saved: SavedSeat[], random: RandomInt): Row[] =>
  saved.reduce<Row[]>((rows, s) => (!s.bot ? withMe(addPerson(rows, s.name), s.me) : s.name
    ? [...rows, { id: freeId(rows), name: s.name, n: 0, bot: true }]
    : addBot(rows, random)), []);

export const tableRows = (saved: SavedSeat[] | undefined, random: RandomInt): Row[] =>
  saved && saved.length >= 2 && saved.some(s => !s.bot) ? fromSaved(saved, random) : addPerson(addPerson([]));

export const soloRows = (saved: SavedSeat[] | undefined, random: RandomInt): Row[] => {
  if (saved && saved.length >= 2 && saved.filter(s => !s.bot).length === 1) return fromSaved(saved, random);
  let rows = addPerson([]);
  for (let i = 0; i < SOLO_OPPONENTS; i++) rows = addBot(rows, random);
  return rows;
};
