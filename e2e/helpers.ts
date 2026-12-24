// Shared by the browser tests of the sharing feature. The local channel (localStorage + the `storage`
// event between pages of one context) stands in for Firebase: each page is one phone.
import { expect, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from '@playwright/test';

export const APP = '/7-e-Mezzo/';

export async function newContext(browser: Browser, options?: BrowserContextOptions): Promise<BrowserContext> {
  const context = await browser.newContext(options);
  await context.addInitScript(() => localStorage.setItem('7-e-mezzo:canale', 'locale'));
  return context;
}

export async function openSetup(page: Page) {
  await page.goto(APP);
  await expect(page.getByRole('heading', { name: 'Chi gioca' })).toBeVisible();
}

/** The rules as someone left them who lets «banco» be called at the first giro: bets go up to the whole pot at once. */
export const allowBanco = (on: Page | BrowserContext) =>
  on.addInitScript(() => {
    if (localStorage.getItem('7-e-mezzo:impostazioni')) return;
    localStorage.setItem('7-e-mezzo:impostazioni', JSON.stringify({
      sound: true, motion: 'auto', motionNoticeDismissed: false, light: 'alogena', cardSkin: 'gioco',
      lastGame: { ante: 0.2, rules: { allowAllInFirstGiro: true, giriPerDealer: 3 }, deck: 'nostro' },
    }));
  });

/** The names in the setup, in table order; who has none goes by the grey text of the field. */
export const nameFields = (page: Page) => page.getByRole('textbox', { name: /^Nome del giocatore/ });

export async function addPlayer(page: Page, name: string) {
  await page.getByRole('button', { name: 'Aggiungi un giocatore' }).click();
  await nameFields(page).last().fill(name);
}

/** Types the ante: in the panel on a phone, in the page where the rules are always open. */
export async function setAnte(page: Page, ante: string) {
  const change = page.getByRole('button', { name: /Cambia$/ });
  const onPhone = await change.isVisible();
  if (onPhone) await change.click();
  await page.getByLabel('Altra imposta in euro').fill(ante);
  if (onPhone) await page.getByRole('dialog').getByRole('button', { name: 'Fatto', exact: true }).click();
}

export async function startGame(page: Page, opts: { ante?: string; players?: string[] } = {}) {
  await openSetup(page);
  for (const name of opts.players ?? []) {
    await addPlayer(page, name);
  }
  if (opts.ante) await setAnte(page, opts.ante);
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await expect(page.getByRole('button', { name: /Raccogli le imposte/ })).toBeVisible();
  await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
  await expect(page.getByRole('group', { name: 'Chi gioca' })).toBeVisible();
}

/**
 * A shared game of four: "Giocatore 1" (the dealer), "Giocatore 2" (the first challenger), Anna and
 * Bruno (or the two names given), ante 0,20, so the pot is 0,80. Returns the link to watch it.
 */
export async function startShared(host: Page, players = ['Anna', 'Bruno']): Promise<string> {
  await startGame(host, { players, ante: '0.20' });
  await openSharePanel(host);
  await host.getByRole('button', { name: 'Condividi', exact: true }).click();
  const link = await host.getByRole('textbox', { name: 'Link alla partita' }).inputValue();
  await closeSharePanel(host);
  return link;
}

export async function openSharePanel(host: Page) {
  await fromMenu(host, 'Condividi partita');
  await expect(host.getByRole('dialog', { name: 'Condividi partita' })).toBeVisible();
}

export async function closeSharePanel(host: Page) {
  const dialog = host.getByRole('dialog', { name: 'Condividi partita' });
  await dialog.getByRole('button', { name: 'Chiudi' }).click();
  await expect(dialog).toBeHidden();
}

/** A line of the menu, which is a panel. */
export const menuItem = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name });
export async function fromMenu(page: Page, name: string | RegExp) {
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await menuItem(page, name).click();
}

/** The two outcomes of a hand with a real deck. */
export const dealerWins = (page: Page) => page.getByTestId('dealer-wins');
export const challengerWins = (page: Page) => page.getByTestId('challenger-wins');

/** Builds this bet with the coins, from nothing. */
export async function setBet(page: Page, amount: string) {
  const clear = page.getByRole('button', { name: 'Azzera la puntata' });
  if (await clear.isVisible()) await clear.click();
  let cents = Math.round(Number(amount.replace(',', '.')) * 100);
  for (const coin of [200, 100, 50, 20, 10, 5]) {
    for (; cents >= coin; cents -= coin) await page.getByRole('button', { name: `Aggiungi ${(coin / 100).toFixed(2).replace('.', ',')} €` }).click();
  }
}

export const balance = (viewer: Page) => viewer.getByTestId('my-balance');
/** In the figures at the top or, where the plate says it, under the plate. */
export const potOf = (viewer: Page) => viewer.getByTestId('pot-amount').or(viewer.getByTestId('pot-total')).first();

export const roomIdOf = (link: string): string => link.split('#/partecipa/')[1];

/**
 * Another phone that opens the link and has not said who it is. The pages of one context share their
 * storage, where another page's choice is remembered: this one forgets it, once, before the app reads
 * it (a reload of this page keeps its own).
 */
export async function newPhone(context: BrowserContext, link: string): Promise<Page> {
  const viewer = await context.newPage();
  await viewer.addInitScript(key => {
    if (sessionStorage.getItem('e2e:telefono-nuovo')) return;
    sessionStorage.setItem('e2e:telefono-nuovo', 'si');
    localStorage.removeItem(key);
  }, `7-e-mezzo:chi-sei:${roomIdOf(link)}`);
  await viewer.goto(link);
  await expect(viewer.getByRole('heading', { name: 'Chi sei?' })).toBeVisible();
  return viewer;
}

/** A new phone that says it is `name`, which no other page may hold. */
export async function watchAs(context: BrowserContext, link: string, name: string): Promise<Page> {
  const viewer = await newPhone(context, link);
  await viewer.getByRole('button', { name, exact: true }).click();
  await expect(balance(viewer)).toBeVisible();
  return viewer;
}

/** The deck of the next game, from the top: only the first cards need to be said (development only). */
export const stackDeck = (page: Page, cards: string[]) =>
  page.addInitScript(list => localStorage.setItem('7-e-mezzo:mazzo', JSON.stringify(list)), cards);

/** Starts a game «Con le carte dell'app» with these players, the first of whom deals; ante 0,20, not shared yet. */
export async function setupWithCards(host: Page, players = ['Marco', 'Anna', 'Bruno']) {
  await openSetup(host);
  for (const name of players) await addPlayer(host, name);
  for (const name of ['Giocatore 1', 'Giocatore 2']) await host.getByRole('button', { name: `Rimuovi ${name}` }).click();
  await host.getByRole('radio', { name: 'Uso le carte in app' }).click();
  await host.getByRole('button', { name: 'Inizia Partita' }).click();
  await expect(host.getByRole('dialog', { name: 'Condividi partita' })).toBeVisible();
}

/** The same, shared and with the antes in: returns the link. */
export async function startWithCards(host: Page, players?: string[]): Promise<string> {
  await setupWithCards(host, players);
  await host.getByRole('button', { name: 'Condividi', exact: true }).click();
  const link = await host.getByRole('textbox', { name: 'Link alla partita' }).inputValue();
  await closeSharePanel(host);
  await host.getByRole('button', { name: /Raccogli le imposte/ }).click();
  return link;
}
