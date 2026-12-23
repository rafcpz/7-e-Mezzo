// The players the app moves, with the app's own cards: alone against them, and at a table with other phones.
import { expect, test, type Page } from '@playwright/test';
import { closeSharePanel, newContext, newPhone, openSetup, openSharePanel, stackDeck, watchAs } from './helpers';

const seat = (page: Page, name: string) => page.getByTestId('seat').and(page.getByRole('button', { name, exact: true }));
const panel = (page: Page, name: string) => page.getByRole('group', { name: `Carte di ${name}` });
const status = (page: Page) => page.getByTestId('card-status');
const addBot = (page: Page) => page.getByRole('button', { name: "Aggiungi un giocatore dell'app" });
const collect = (page: Page) => page.getByRole('button', { name: /Raccogli le puntate/ });
const SECRET = /prudente|equilibrato|spericolato/i;

async function rename(page: Page, from: string, to: string) {
  await page.getByRole('button', { name: `Modifica ${from}`, exact: true }).click();
  await page.locator('input:focus').fill(to);
  await page.getByTitle('Salva').click();
}

/** The setup with these people and then the app's players, renamed; the first deals. */
async function seats(page: Page, people: string[], bots: string[], botsFirst = false) {
  await openSetup(page);
  await page.getByRole('radio', { name: /Con le carte dell'app/ }).click();
  await rename(page, 'Giocatore 1', people[0]);
  if (people[1]) await rename(page, 'Giocatore 2', people[1]);
  else await page.getByRole('button', { name: 'Rimuovi Giocatore 2' }).click();
  for (const name of bots) {
    await addBot(page).click();
    const label = (await page.getByTitle('Modifica').last().getAttribute('aria-label'))!;
    await rename(page, label.replace('Modifica ', ''), name);
  }
  if (botsFirst) for (const p of [...people].reverse()) for (const _ of bots) await page.getByRole('button', { name: `Sposta giù ${p}` }).click();
}

test('alone: no sharing, the own card in view, the app player plays by itself', async ({ browser }) => {
  const context = await newContext(browser);
  const page = await context.newPage();
  await stackDeck(page, ['coppe-7', 'spade-7']);
  await seats(page, ['Anna'], ['Gino']);
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await collect(page).click();
  await page.getByRole('button', { name: 'Dai le carte a Gino' }).click();
  // Anna sees her 7 at once, and not Gino's
  await expect(panel(page, 'Anna').getByRole('img', { name: 'Sette di spade' })).toBeVisible();
  await expect(status(page)).toHaveText('Gino sta decidendo');
  expect(await page.content()).not.toContain('Sette di coppe');
  // Gino bets and stops at 7; Anna, the bank, stops too and wins the tie
  const stand = page.getByRole('button', { name: 'Sto', exact: true });
  await expect(stand).toBeEnabled({ timeout: 10_000 });
  await stand.click();
  await expect(status(page)).toHaveText(/^Vince il banco: Gino −/);
  await expect(panel(page, 'Gino').getByRole('img', { name: 'Sette di coppe' })).toBeVisible();
  expect(await page.content()).not.toMatch(SECRET);
  expect(await page.evaluate(() => localStorage.getItem('7-e-mezzo:condivisione'))).toBeNull();
});

test('its bank deals by itself, or at a tap, and waits after «Annulla»', async ({ browser }) => {
  const context = await newContext(browser);
  const page = await context.newPage();
  await stackDeck(page, ['coppe-7', 'spade-7']);
  await seats(page, ['Anna'], ['Gino', 'Pina'], true);
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await collect(page).click();
  await expect(page.getByText('Gino sta per dare le carte')).toBeVisible();
  await expect(page.getByRole('button', { name: /Chiudi banco/ })).toHaveCount(0);
  // Pina plays first; then the bank would wait 4 seconds, and a tap comes before
  await expect(status(page)).toHaveText('Pina sta decidendo', { timeout: 10_000 });
  await expect(status(page)).toHaveText(/^Vince/, { timeout: 25_000 });
  await page.getByRole('button', { name: 'Dai tu le carte' }).click();
  await expect(page.getByRole('heading', { name: 'Tocca a te: quanto punti?' })).toBeVisible();
  await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await page.getByRole('button', { name: 'Punta 0,20 €' }).click();
  await page.getByRole('button', { name: 'Sto', exact: true }).click();
  await expect(status(page)).toHaveText(/^Vinc/, { timeout: 25_000 });
  await page.getByRole('button', { name: "Annulla l'ultima mossa" }).click();
  await page.waitForTimeout(5000);
  await expect(page.getByRole('button', { name: 'Dai le carte ad Anna' })).toBeVisible();
  await expect(seat(page, 'Anna')).toBeEnabled();
});

test('a reload in the middle of its turn goes on, and the seats change between two banks', async ({ browser }) => {
  const context = await newContext(browser);
  const page = await context.newPage();
  await seats(page, ['Anna'], ['Gino']);
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await collect(page).click();
  await page.getByRole('button', { name: 'Dai le carte a Gino' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Riprendi' }).click();
  await expect(status(page)).not.toHaveText('Gino sta decidendo', { timeout: 25_000 });
  const stand = page.getByRole('button', { name: 'Sto', exact: true });
  if (await stand.isVisible()) await stand.click();
  await expect(status(page)).toHaveText(/^Vince/);
  if (await page.getByRole('button', { name: /Chiudi banco/ }).isVisible()) await page.getByRole('button', { name: /Chiudi banco/ }).click();
  await page.getByRole('button', { name: /Chi entra, chi esce/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Chi entra, chi esce?' });
  await addBot(dialog as unknown as Page).click();
  await expect(dialog.getByRole('img', { name: "giocatore dell'app" })).toHaveCount(2);
  await expect(dialog.getByRole('button', { name: 'Esce Anna' })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Esce Gino' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Fatto' }).click();
  // «Io sono» offers the people only
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: /^Io sono/ }).click();
  await expect(page.getByRole('dialog', { name: 'Chi sei?' }).getByRole('button', { name: 'Gino' })).toHaveCount(0);
});

test('at a table with another phone: it is waited for, the app player is not', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await stackDeck(host, ['coppe-7', 'spade-7']);
  await seats(host, ['Marco', 'Anna'], ['Gino'], true); // Gino deals, then Marco, then Anna
  await host.getByRole('button', { name: 'Inizia Partita' }).click();
  await host.getByRole('button', { name: 'Condividi', exact: true }).click();
  const link = await host.getByRole('textbox', { name: 'Link alla partita' }).inputValue();
  await closeSharePanel(host);
  await collect(host).click();
  await seat(host, 'Anna').click();
  await expect(host.getByText('Aspettiamo Anna', { exact: true })).toBeVisible();

  const phone = await newPhone(context, link);
  await expect(phone.getByRole('button', { name: 'Marco' })).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Gino' })).toHaveCount(0);
  await phone.close();
  const anna = await watchAs(context, link, 'Anna');
  await expect(anna.getByRole('img', { name: "giocatore dell'app" }).first()).toBeVisible();
  // The bank deals by itself; Anna plays from her phone
  await expect(anna.getByRole('img', { name: 'Sette di coppe' })).toBeVisible({ timeout: 10_000 });
  await anna.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await anna.getByRole('button', { name: 'Punta 0,20 €' }).click();
  await anna.getByRole('button', { name: 'Sto', exact: true }).click();
  await expect(status(anna)).toHaveText('Vince il banco: −0,20 €', { timeout: 10_000 }); // 7 against 7
  const everything = await anna.evaluate(() => document.documentElement.outerHTML + Object.entries(localStorage).filter(([k]) => k !== '7-e-mezzo:partita').join());
  expect(everything).not.toMatch(SECRET);
  await openSharePanel(host);
});

test('the setup: only people and app players that can play', async ({ browser }) => {
  const context = await newContext(browser);
  const page = await context.newPage();
  await openSetup(page);
  await expect(addBot(page)).toHaveCount(0);
  await page.getByRole('radio', { name: /Con le carte dell'app/ }).click();
  await addBot(page).click();
  await expect(page.getByRole('img', { name: "giocatore dell'app" })).toHaveCount(1);
  await page.getByRole('radio', { name: 'Con il nostro mazzo' }).click();
  await expect(page.getByText('Giocatori (2)')).toBeVisible();
  await page.getByRole('radio', { name: /Con le carte dell'app/ }).click();
  await expect(page.getByText('Giocatori (3)')).toBeVisible();
  await addBot(page).click();
  for (const n of [1, 2]) await page.getByRole('button', { name: `Rimuovi Giocatore ${n}` }).click();
  await expect(page.getByText('Serve almeno una persona.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Inizia Partita' })).toBeDisabled();
});
