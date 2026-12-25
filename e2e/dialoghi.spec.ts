// The panels over the game share one component (components/Sheet.tsx): the keyboard goes in, stays in,
// closes with Escape and comes back. And the small controls are 44px to the finger.
import { expect, test, type Page } from '@playwright/test';
import { fromMenu, newContext, openSetup, startGame } from './helpers';

const PHONE = { width: 390, height: 844 };
const menu = (item: string | RegExp) => (page: Page) => fromMenu(page, item);
const focusIn = (page: Page) => page.evaluate(() => {
  const dialog = document.querySelector('dialog,[role=dialog]');
  return !!dialog && (dialog.contains(document.activeElement) || document.activeElement === dialog);
});
const focusedName = (page: Page) => page.evaluate(() => {
  const el = document.activeElement!;
  return el.getAttribute('aria-label') ?? (el === document.body ? 'BODY' : el.textContent!.trim());
});

/** Focus goes in, Tab never reaches the page behind, Escape closes and gives the focus back. */
async function checkKeyboard(page: Page, open: (page: Page) => Promise<void>, back: string | RegExp) {
  await open(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(await focusIn(page), 'the focus goes in').toBe(true);
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    // After the last control the browser may give the focus to its own bar, never to the page behind
    expect(await focusIn(page) || await focusedName(page) === 'BODY', 'Tab stays in').toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await focusedName(page)).toMatch(back);
}

const boxes = (page: Page) => page.getByRole('dialog').locator('button').evaluateAll(all => all.map(b => {
  const { width, height } = b.getBoundingClientRect();
  return { name: b.getAttribute('aria-label') ?? b.textContent, small: Math.min(width, height) < 44 };
}).filter(b => b.small));

test('the panels of the game work from the keyboard', async ({ browser }) => {
  const context = await newContext(browser, { viewport: PHONE });
  const page = await context.newPage();
  await startGame(page, { players: ['Anna'] });
  await checkKeyboard(page, p => p.getByRole('button', { name: 'Menu' }).click(), 'Menu');
  await checkKeyboard(page, menu('Classifica'), 'Menu');
  await checkKeyboard(page, menu('Storico'), 'Menu');
  await checkKeyboard(page, menu(/^Io sono/), 'Menu');
  await checkKeyboard(page, menu('Condividi partita'), 'Menu');
  await checkKeyboard(page, menu('Chiudi la serata'), 'Menu');
  await page.getByRole('button', { name: 'Chiudi banco e passa la matta' }).click();
  await checkKeyboard(page, p => p.getByRole('button', { name: 'Chi entra, chi esce?' }).click(), 'Chi entra, chi esce?');
  await context.close();
});

test('the panels of a game with the app\'s cards work from the keyboard', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openSetup(page);
  await page.getByRole('radio', { name: 'Gioco da solo' }).click();
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await checkKeyboard(page, menu(/^Mazzo/), 'Menu');
  await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
  await page.getByRole('button', { name: /^Dai le carte/ }).click();
  await checkKeyboard(page, p => p.getByRole('button', { name: 'Annulla questa mano' }).click(), 'Annulla questa mano');
});

test('a tap beside a panel closes it, but not the summary of the night', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await startGame(page);
  await fromMenu(page, 'Storico');
  await page.getByRole('dialog').getByText('Storico').click(); // inside: it stays
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.mouse.click(195, 12);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await fromMenu(page, 'Chiudi la serata');
  const { y, height } = (await page.getByRole('dialog').boundingBox())!;
  expect(Math.abs(y + height / 2 - PHONE.height / 2)).toBeLessThan(2); // in the middle of the screen
  await page.mouse.click(195, 12);
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('every control is at least 44px to the finger', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await startGame(page);
  await fromMenu(page, 'Storico');
  expect(await boxes(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await fromMenu(page, 'Chiudi la serata');
  expect(await boxes(page)).toEqual([]);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Menu' }).click();
  expect(await boxes(page)).toEqual([]);
  await page.keyboard.press('Escape');

  // The game itself, with a bet to clear
  for (const [width, height] of [[390, 844], [320, 568], [667, 375]]) {
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
    const small = await page.locator('.game-layout > :last-child button, .game-root > div:first-child button').evaluateAll(all => all.filter(b => {
      const r = b.getBoundingClientRect();
      return Math.min(r.width, r.height) < 44;
    }).map(b => b.getAttribute('aria-label') ?? b.textContent));
    expect(small, `${width}x${height}`).toEqual([]);
    await page.getByRole('button', { name: 'Azzera la puntata' }).click();
  }
});

test('setup says what a field is and what is wrong with the ante', async ({ page }) => {
  await openSetup(page);
  await expect(page.getByRole('textbox', { name: 'Nome del giocatore 1' })).toBeVisible();
  await page.getByLabel('Imposta in euro').fill('0,001');
  await expect(page.getByRole('alert')).toBeVisible();
});

test('the rules of the setup open in a panel on a phone', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openSetup(page);
  await checkKeyboard(page, p => p.getByRole('button', { name: /Cambia$/ }).click(), /Cambia$/);
});
