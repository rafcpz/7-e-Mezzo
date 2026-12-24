import { describe, expect, it } from 'vitest';
import { addBot, chooseMe, addPerson, moveRow, renameClashingBots, rowName, sameNameIds, soloRows, tableRows, toSaved, toSeats, visibleRows, type Row } from './setupSeats';

const first = () => 0;
const names = (rows: Row[]) => rows.map(rowName);
const typed = (rows: Row[], i: number, name: string) => rows.map((r, j) => (j === i ? { ...r, name } : r));

describe('the rows of the setup', () => {
  it('starts with two people without a name', () => {
    expect(names(tableRows(undefined, first))).toEqual(['Giocatore 1', 'Giocatore 2']);
  });

  it('who has no name keeps the same one when the rows move or others leave', () => {
    let rows = addPerson(tableRows(undefined, first), 'Carla');
    rows = moveRow(moveRow(rows, 'nostro', rows[2].id, -1), 'nostro', rows[2].id, -1);
    expect(names(rows)).toEqual(['Carla', 'Giocatore 1', 'Giocatore 2']);
    expect(names(addPerson(rows.slice(1)))).toEqual(['Giocatore 1', 'Giocatore 2', 'Giocatore 3']);
    expect(names(addPerson(rows.filter(r => r.n !== 1)))).toEqual(['Carla', 'Giocatore 2', 'Giocatore 1']);
  });

  it('a new person never gets a name someone has typed', () => {
    const rows = typed(tableRows(undefined, first), 0, 'giocatore 3');
    expect(names(addPerson(rows))).toEqual(['giocatore 3', 'Giocatore 2', 'Giocatore 4']);
  });

  it('the app players are out of sight with a real deck, and the rows on screen swap over them', () => {
    let rows = addPerson(addBot(addPerson([], 'Anna'), first), 'Bruno');
    expect(names(visibleRows(rows, 'nostro'))).toEqual(['Anna', 'Bruno']);
    rows = moveRow(rows, 'nostro', rows[2].id, -1);
    expect(names(visibleRows(rows, 'nostro'))).toEqual(['Bruno', 'Anna']);
    expect(names(rows)).toEqual(['Bruno', 'Gino', 'Anna']);
    expect(moveRow(rows, 'app', rows[0].id, -1)).toBe(rows);
  });

  it('an app player whose name was taken meanwhile gets another', () => {
    const rows = typed(addBot(tableRows(undefined, first), first), 0, 'gino');
    const back = renameClashingBots(rows, first);
    expect(names(back)).toEqual(['gino', 'Giocatore 2', 'Pina']);
    expect(renameClashingBots(back, first)).toBe(back);
  });

  it('finds equal names, also with the one a nameless person goes by', () => {
    const rows = tableRows(undefined, first);
    expect(sameNameIds(rows)).toEqual([]);
    expect(sameNameIds(typed(rows, 1, ' GIOCATORE 1 '))).toEqual(rows.map(r => r.id));
  });

  it('alone: one person and three app players with different names', () => {
    const rows = soloRows(undefined, first);
    expect(rows.map(r => !!r.bot)).toEqual([false, true, true, true]);
    expect(new Set(names(rows)).size).toBe(4);
  });

  it('comes back as it was saved, and what cannot be played starts anew', () => {
    const rows = typed(addBot(tableRows(undefined, first), first), 0, ' Anna ');
    const saved = toSaved(rows);
    expect(saved).toEqual([{ name: 'Anna' }, { name: '' }, { name: 'Gino', bot: true }]);
    expect(toSeats(tableRows(saved, first))).toEqual([{ name: 'Anna' }, { name: 'Giocatore 2' }, { name: 'Gino', bot: true }]);
    expect(names(tableRows([{ name: 'Gino', bot: true }, { name: 'Pina', bot: true }], first))).toEqual(['Giocatore 1', 'Giocatore 2']);
    expect(soloRows([{ name: 'Anna' }, { name: 'Bruno' }], first)).toHaveLength(4);
    expect(names(soloRows([{ name: 'Pina', bot: true }, { name: 'Anna' }], first))).toEqual(['Pina', 'Anna']);
  });

  it('at most one person plays on this phone, and is remembered', () => {
    const rows = addBot(tableRows([{ name: 'Anna' }, { name: 'Bruno' }], first), first);
    const who = (all: typeof rows) => all.filter(r => r.me).map(r => r.name);
    const anna = chooseMe(rows, rows[0].id);
    expect(who(anna)).toEqual(['Anna']);
    const bruno = chooseMe(anna, rows[1].id);
    expect(who(bruno)).toEqual(['Bruno']);
    expect(who(chooseMe(bruno, null))).toEqual([]);
    expect(who(chooseMe(bruno, rows[2].id))).toEqual([]); // not one of the app's
    expect(who(tableRows(toSaved(bruno), first))).toEqual(['Bruno']);
    expect(toSaved(bruno)[1]).toEqual({ name: 'Bruno', me: true });
  });
});
