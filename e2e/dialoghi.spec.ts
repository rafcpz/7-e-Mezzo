// The panels over the game share one component (components/Sheet.tsx): the keyboard goes in, stays in,
// closes with Escape and comes back. And the small controls are 44px to the finger.
import { expect, test, type Page } from '@playwright/test';
import { newContext, openSetup, startGame } from './helpers';

const PHONE = { width: 390, height: 844 };
const fromMenu = (item: string | RegExp) => async (page: Page) => {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: item }).click();
};
const focusIn = (page: Page) => page.evaluate(() => {
  const dialog = document.querySelector('dialog,[role=dialog]');
  return !!dialog && (dialog.contains(document.activeElement) || document.activeElement === dialog);
});
const focusedName = (page: Page) => page.evaluate(() => {
  const el = document.activeElement!;
  return el.getAttribute('aria-label') ?? (el === document.body ? 'BODY' : el.textContent!.trim());
});

/** Focus goes in, Tab never reaches the page behind, Escape closes and gives the focus back. */
async function checkKeyboard(page: Page, open: (page: Page) => Promise<void>, back: string) {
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
  expect(await focusedName(page)).toBe(back);
}

const boxes = (page: Page) => page.getByRole('dialog').locator('button').evaluateAll(all => all.map(b => {
  const { width, height } = b.getBoundingClientRect();
  return { name: b.getAttribute('aria-label') ?? b.textContent, small: Math.min(width, height) < 44 };
}).filter(b => b.small));

test('the panels of the game work from the keyboard', async ({ browser }) => {
  const context = await newContext(browser, { viewport: PHONE });
  const page = await context.newPage();
  await startGame(page, { players: ['Anna'] });
  await checkKeyboard(page, fromMenu('Storico'), 'Menu');
  await checkKeyboard(page, fromMenu(/^Io sono/), 'Menu');
  await checkKeyboard(page, fromMenu('Condividi partita'), 'Menu');
  await checkKeyboard(page, p => p.getByRole('button', { name: 'Esci dalla partita' }).click(), 'Esci dalla partita');
  await page.getByRole('button', { name: 'Chiudi banco e passa il mazzo' }).click();
  await checkKeyboard(page, p => p.getByRole('button', { name: 'Chi entra, chi esce?' }).click(), 'Chi entra, chi esce?');
  await context.close();
});

test('the panels of a game with the app\'s cards work from the keyboard', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openSetup(page);
  await page.getByRole('radio', { name: "Con le carte dell'app" }).click();
  await page.getByRole('button', { name: 'Rimuovi Giocatore 2' }).click();
  await page.getByRole('button', { name: "Aggiungi un giocatore dell'app" }).click();
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await checkKeyboard(page, fromMenu(/^Mazzo/), 'Menu');
  await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
  await page.getByRole('button', { name: /^Dai le carte/ }).click();
  await checkKeyboard(page, p => p.getByRole('button', { name: 'Annulla questa mano' }).click(), 'Annulla questa mano');
});

test('a tap beside a panel closes it, but not the summary of the night', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await startGame(page);
  await fromMenu('Storico')(page);
  await page.getByRole('dialog').getByText('Storico').click(); // inside: it stays
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.mouse.click(195, 12);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Esci dalla partita' }).click();
  const { y, height } = (await page.getByRole('dialog').boundingBox())!;
  expect(Math.abs(y + height / 2 - PHONE.height / 2)).toBeLessThan(2); // in the middle of the screen
  await page.mouse.click(195, 12);
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('every control is at least 44px to the finger', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await startGame(page);
  await fromMenu('Storico')(page);
  expect(await boxes(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Esci dalla partita' }).click();
  expect(await boxes(page)).toEqual([]);
  await page.keyboard.press('Escape');

  // The amount that clears the bet is drawn small, but takes the tap on the room around it
  const reach = await page.getByRole('button', { name: /tocca per azzerare/ }).evaluate(b => {
    const { left, width, top, height } = b.getBoundingClientRect();
    let hit = 0;
    for (let y = top - 20; y < top + height + 20; y++) if (document.elementFromPoint(left + width / 2, y) === b) hit++;
    return hit;
  });
  expect(reach).toBeGreaterThanOrEqual(44);
});

test('setup says what a field is and what is wrong with the ante', async ({ page }) => {
  await openSetup(page);
  await page.getByRole('button', { name: 'Modifica Giocatore 1' }).click();
  await expect(page.getByRole('textbox', { name: 'Nuovo nome di Giocatore 1' })).toBeFocused();
  await page.keyboard.press('Escape');
  await page.getByLabel('Imposta in euro').fill('0,001');
  await expect(page.getByRole('alert')).toBeVisible();
});

test('the arrows go through the menu, and Escape gives the focus back to its button', async ({ browser }) => {
  const context = await newContext(browser, { viewport: PHONE });
  const page = await context.newPage();
  await startGame(page, { players: ['Anna'] });
  const button = page.getByRole('button', { name: 'Menu' });
  const items = page.getByRole('menu').locator('[role^=menuitem]');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(items.first()).toBeFocused();
  const count = await items.count();
  expect(count).toBeGreaterThan(2);
  for (let i = 1; i < count; i++) {
    await page.keyboard.press('ArrowDown');
    await expect(items.nth(i)).toBeFocused();
  }
  await page.keyboard.press('ArrowDown'); // from the last to the first, and back
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('Home');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(items).toHaveCount(0);
  await expect(button).toBeFocused();
  await context.close();
});
