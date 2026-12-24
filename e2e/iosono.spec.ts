// «Io sono»: the phone that runs the table belongs to one of the players too.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { APP, closeSharePanel, fromMenu, newContext, newPhone, openSharePanel, roomIdOf, startGame, startShared, watchAs } from './helpers';

const seat = (page: Page, name: string) =>
  page.getByTestId('seat').and(page.getByRole('button', { name, exact: true }));
const mine = (page: Page) => page.getByTestId('my-seat');
const controls = (page: Page) => page.locator('.hand-controls');
const myTurn = (page: Page) => controls(page).getByRole('heading', { name: /^Tocca a te!/ });
const picker = (page: Page) => page.getByRole('dialog', { name: 'Chi sei?' });
// A held name says so after it, so the button's name only starts with the player's
const choice = (page: Page, name: string) => picker(page).getByRole('button', { name: new RegExp(`^${name}`) });

async function openPicker(page: Page) {
  await fromMenu(page, /^Io sono/);
  await expect(picker(page)).toBeVisible();
}

async function iAm(page: Page, name: string) {
  await openPicker(page);
  await choice(page, name).click();
  await expect(picker(page)).toBeHidden();
}

// The two notes of the turn chime, told apart from the coins' sounds by their pitch
const countChime = (context: BrowserContext) =>
  context.addInitScript(() => {
    const w = window as unknown as { chimeNotes: number };
    w.chimeNotes = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      if (this.type === 'triangle' && [659.25, 880].some(f => Math.abs(this.frequency.value - f) < 0.1)) w.chimeNotes++;
      start.call(this, when);
    };
  });
const chimeNotes = (page: Page) => page.evaluate(() => (window as unknown as { chimeNotes: number }).chimeNotes);

test('the table knows who you are: your seat, your turn and its sound', async ({ browser }) => {
  const context = await newContext(browser);
  await countChime(context);
  const host = await context.newPage();
  await host.setViewportSize({ width: 375, height: 667 });
  await startGame(host, { players: ['Anna', 'Bruno'], ante: '0.20' }); // "Giocatore 2" is up

  await iAm(host, 'Anna');
  await expect(mine(host)).toHaveCount(1);
  await expect(seat(host, 'Anna').getByTestId('my-seat')).toBeVisible();
  await expect(myTurn(host)).toBeHidden();
  expect(await chimeNotes(host)).toBe(0);

  await seat(host, 'Anna').click();
  await expect(myTurn(host)).toBeVisible();
  await expect(host.getByRole('button', { name: /^Vinci tu/ })).toBeVisible();
  await expect.poll(() => chimeNotes(host)).toBe(2);
  await seat(host, 'Bruno').click();
  await expect(myTurn(host)).toBeHidden();
  await expect(host.getByRole('button', { name: /^Vince Bruno/ })).toBeVisible();

  // Sound off, no chime
  await host.getByRole('button', { name: 'Menu' }).click();
  await host.getByRole('switch', { name: 'Suoni' }).click();
  await host.keyboard.press('Escape');
  await seat(host, 'Anna').click();
  await expect(myTurn(host)).toBeVisible();
  await host.waitForTimeout(300);
  expect(await chimeNotes(host)).toBe(2);

  // Your own hand is played right here
  await controls(host).getByRole('button', { name: /^Imposta/ }).click();
  await host.getByRole('button', { name: /^Vinci tu/ }).click();
  await expect(seat(host, 'Anna')).toContainText('0,00 €');

  // Remembered with the game
  await host.reload();
  await host.getByRole('button', { name: 'Riprendi' }).click();
  await expect(seat(host, 'Anna').getByTestId('my-seat')).toBeVisible();

  await iAm(host, 'Nessuno');
  await expect(mine(host)).toHaveCount(0);
  await context.close();
});

test('your name is taken for the other phones, and theirs for you', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const phone = await newPhone(context, link);
  const onPhone = (name: string) => phone.getByRole('button', { name: new RegExp(`^${name}`) });

  await iAm(host, 'Anna');
  await expect(onPhone('Anna')).toBeDisabled();
  await expect(onPhone('Anna')).toContainText('già su un altro telefono');

  await iAm(host, 'Bruno');
  await expect(onPhone('Anna')).toBeEnabled();
  await expect(onPhone('Bruno')).toBeDisabled();

  await onPhone('Anna').click();
  await expect(phone.getByTestId('my-balance')).toBeVisible();
  await openPicker(host);
  await expect(choice(host, 'Anna')).toBeDisabled();
  await expect(choice(host, 'Anna')).toContainText('già su un altro telefono');
  await expect(choice(host, 'Bruno')).toBeEnabled();
  await host.getByRole('button', { name: 'Chiudi', exact: true }).click();

  // Sharing stops: nobody is held any more
  await openSharePanel(host);
  await host.getByRole('button', { name: 'Smetti di condividere' }).click();
  await closeSharePanel(host);
  await openPicker(host);
  await expect(choice(host, 'Anna')).toBeEnabled();
  await context.close();
});

test('a phone that got your name first keeps it, and the table says so', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  await iAm(host, 'Anna');
  await expect(mine(host)).toHaveCount(1);

  // Another tab of the same storage writes the claim as its own would
  const other = await context.newPage();
  await other.goto(APP + '#/partecipa/non-valido');
  await other.evaluate(room => {
    const saved = JSON.parse(localStorage.getItem('7-e-mezzo:partita')!);
    const anna = saved.state.players.find((p: { name: string }) => p.name === 'Anna').id;
    localStorage.setItem(`7-e-mezzo:canale-locale:posti:${room}:${anna}`, 'un-altro-telefono');
  }, roomIdOf(link));

  await expect(host.getByRole('status').filter({ hasText: 'Anna è già su un altro telefono' })).toBeVisible();
  await expect(mine(host)).toHaveCount(0);
  await context.close();
});

// The proposal keeps its place and its «Usa»: the notice goes where nothing is
for (const keys of ['away', 'out', 'editing'] as const) {
  for (const [width, height] of [[360, 590], [390, 780], [667, 375]] as const) {
    test(`the table says it also while a bet is proposed (keys ${keys}, ${width} x ${height})`, async ({ browser }) => {
      const context = await newContext(browser);
      const host = await context.newPage();
      await host.setViewportSize({ width, height });
      const link = await startShared(host);
      const player = await watchAs(context, link, 'Giocatore 2');
      await iAm(host, 'Anna');
      await expect(mine(host)).toHaveCount(1);
      // An amount the dealer typed first keeps the keys out
      if (keys === 'out') await host.getByRole('button', { name: 'Aggiungi 0,50 €' }).click();
      await player.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
      await player.getByRole('button', { name: /^Punta 0/ }).click();
      await expect(host.getByTestId('proposal-notice')).toBeVisible();
      if (keys === 'editing') await host.getByRole('button', { name: 'Modifica' }).click();
      const places = () => host.locator('.hand-controls button, .play-table button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().top));
      const before = await places();

      const other = await context.newPage();
      await other.goto(APP + '#/partecipa/non-valido');
      await other.evaluate(room => {
        const saved = JSON.parse(localStorage.getItem('7-e-mezzo:partita')!);
        const anna = saved.state.players.find((p: { name: string }) => p.name === 'Anna').id;
        localStorage.setItem(`7-e-mezzo:canale-locale:posti:${room}:${anna}`, 'un-altro-telefono');
      }, roomIdOf(link));

      const message = host.getByRole('status').filter({ hasText: 'Anna è già su un altro telefono' });
      await expect(message).toBeInViewport({ ratio: 1 });
      // While editing, the proposed amount is the one in the field: there is nothing to offer
      if (keys !== 'editing') await expect(host.getByTestId('proposal-notice')).toBeVisible();
      await expect(mine(host)).toHaveCount(0);
      // On a phone on its side any hint line between the keys and the outcomes moves them by half its height
      const allowed = keys === 'out' && width > height ? 8 : 0;
      const after = await places();
      expect(after).toHaveLength(before.length);
      expect(Math.max(...after.map((top, i) => Math.abs(top - before[i])))).toBeLessThan(allowed + 1);
      const covered = await message.evaluate((el) => {
        const m = el.getBoundingClientRect();
        // «Usa» takes the tap around it too, which draws nothing
        return [...document.querySelectorAll('button:not([data-testid="proposal-notice"] + button), [data-testid="proposal-notice"] + button > span, [data-testid="pot-total"], [data-testid="proposal-notice"], [data-testid="bet-amount"]')].filter((b) => {
          const r = b.getBoundingClientRect();
          return r.left < m.right - .5 && m.left < r.right - .5 && r.top < m.bottom - .5 && m.top < r.bottom - .5;
        }).map((b) => b.textContent);
      });
      expect(covered).toEqual([]);
      await context.close();
    });
  }
}

test('a new evening starts with nobody', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await startGame(host, { players: ['Anna'] });
  await iAm(host, 'Anna');
  await fromMenu(host, 'Chiudi la serata');
  await host.getByRole('button', { name: 'Esci', exact: true }).click();
  expect(await host.evaluate(() => localStorage.getItem('7-e-mezzo:io-sono'))).toBeNull();
  await context.close();
});
