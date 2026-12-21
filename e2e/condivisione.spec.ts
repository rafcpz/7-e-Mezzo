import { test, expect, type BrowserContext, type Page } from '@playwright/test';

const APP = '/7-e-Mezzo/';

// The local channel (localStorage + the `storage` event between pages of one context) stands in for Firebase.
async function newContext(browser: import('@playwright/test').Browser): Promise<BrowserContext> {
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('7-e-mezzo:canale', 'locale'));
  return context;
}

async function openSetup(page: Page) {
  await page.goto(APP);
  await expect(page.getByText('Configurazione Tavolo')).toBeVisible();
}

async function startGame(page: Page, opts: { ante?: string; players?: string[] } = {}) {
  await openSetup(page);
  for (const name of opts.players ?? []) {
    await page.getByPlaceholder('Nome nuovo giocatore...').fill(name);
    await page.getByRole('button', { name: 'Aggiungi giocatore' }).click();
  }
  if (opts.ante) await page.getByLabel('Imposta in euro').fill(opts.ante);
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await expect(page.getByRole('button', { name: /Raccogli le puntate/ })).toBeVisible();
  await page.getByRole('button', { name: /Raccogli le puntate/ }).click();
  await expect(page.getByText('Chi gioca', { exact: true })).toBeVisible();
}

// Two players: the setup always starts with "Giocatore 1" and "Giocatore 2", so rename by removing is not needed:
// Anna and Bruno are added to them. Anna is the third seat; names below are looked up in the viewer's "Chi sei?".
async function startShared(host: Page) {
  await startGame(host, { players: ['Anna', 'Bruno'], ante: '0.20' });
  await openSharePanel(host);
  await host.getByRole('button', { name: 'Condividi', exact: true }).click();
  const link = await host.getByRole('textbox', { name: 'Link alla partita' }).inputValue();
  await host.getByRole('dialog', { name: 'Condividi partita' }).getByRole('button', { name: 'Chiudi' }).click();
  await expect(host.getByRole('dialog', { name: 'Condividi partita' })).toBeHidden();
  return link;
}

async function openSharePanel(host: Page) {
  await host.getByRole('button', { name: 'Menu' }).click();
  await host.getByRole('menuitem', { name: 'Condividi partita' }).click();
  await expect(host.getByRole('dialog', { name: 'Condividi partita' })).toBeVisible();
}

const balance = (viewer: Page) => viewer.getByTestId('my-balance');
const potOf = (viewer: Page) => viewer.getByTestId('pot-amount');

test('a player watches the table live', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const viewer = await context.newPage();

  // 4 players (Giocatore 1, Giocatore 2, Anna, Bruno), ante 0,20: pot 0,80
  const link = await startShared(host);
  expect(link).toContain('#/guarda/');

  await viewer.goto(link);
  await expect(viewer.getByRole('heading', { name: 'Chi sei?' })).toBeVisible();
  await viewer.getByRole('button', { name: 'Giocatore 2' }).click();   // the first challenger: the dealer's hand moves this balance
  await expect(balance(viewer)).toHaveText('−0,20 €');
  await expect(potOf(viewer)).toHaveText('0,80 €');
  await expect(viewer.getByTestId('watch-status')).toContainText('In diretta');

  // The host plays a hand: the viewer's own balance and the pot move without reloading the viewer
  await host.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await host.getByRole('button', { name: /Vince il banco/ }).click();
  await expect(balance(viewer)).toHaveText('−0,40 €');
  await expect(potOf(viewer)).toHaveText('1,00 €');
  await expect(viewer.getByText('Ultime mani')).toBeVisible();
  // The lost hand reads as a loss, like the balance above it
  await expect(viewer.getByRole('listitem').filter({ hasText: 'Giocatore 2 perde' })).toContainText('−0,20 €');

  await host.getByRole('button', { name: "Annulla l'ultima mossa" }).click();
  await expect(potOf(viewer)).toHaveText('0,80 €');
  await expect(balance(viewer)).toHaveText('−0,20 €');
  await context.close();
});

test('a sbancato shows its amount once, in the history and to the viewer', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const viewer = await context.newPage();
  const link = await startShared(host);
  await viewer.goto(link);
  await viewer.getByRole('button', { name: 'Giocatore 2' }).click();

  // The first challenger takes the whole pot (0,80 €): the bank is broken
  for (let i = 0; i < 4; i++) await host.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await host.getByRole('button', { name: /Vince Giocatore 2/ }).click();
  await expect(potOf(viewer)).toHaveText('0,00 €');
  await expect(viewer.getByText(/SBANCATO!/)).toBeVisible();
  await expect(viewer.getByText('+0,80 €', { exact: true })).toHaveCount(1);

  await host.getByRole('button', { name: 'Menu' }).click();
  await host.getByRole('menuitem', { name: 'Storico' }).click();
  const history = host.getByRole('dialog', { name: 'Storico' });
  await expect(history.getByText(/SBANCATO!/)).toBeVisible();
  await expect(history.getByText('+0,80 €', { exact: true })).toHaveCount(1);
  await context.close();
});

test('the viewer remembers who you are after a reload', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const viewer = await context.newPage();
  const link = await startShared(host);

  await viewer.goto(link);
  await viewer.getByRole('button', { name: 'Anna' }).click();
  await expect(balance(viewer)).toHaveText('−0,20 €');
  await viewer.reload();
  await expect(balance(viewer)).toHaveText('−0,20 €');
  await expect(viewer.getByRole('heading', { name: 'Chi sei?' })).toBeHidden();

  // "Non sei tu?" asks again
  await viewer.getByRole('button', { name: 'Non sei tu?' }).click();
  await expect(viewer.getByRole('heading', { name: 'Chi sei?' })).toBeVisible();
  await context.close();
});

test('leaving the table closes the room', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const viewer = await context.newPage();
  const link = await startShared(host);

  await viewer.goto(link);
  await viewer.getByRole('button', { name: 'Bruno' }).click();
  await expect(balance(viewer)).toBeVisible();

  await host.getByRole('button', { name: 'Esci dalla partita' }).click();
  await host.getByRole('dialog', { name: 'Riepilogo della serata' }).getByRole('button', { name: 'Esci', exact: true }).click();
  await expect(viewer.getByText('La partita non esiste o è finita.')).toBeVisible();
  await context.close();
});

test('a bad link says so instead of failing', async ({ browser }) => {
  const context = await newContext(browser);
  const page = await context.newPage();
  await page.goto(`${APP}#/guarda/non-valido`);
  await expect(page.getByText('Questo link non è valido.')).toBeVisible();

  await page.goto(`${APP}#/guarda/6f1c1b1e-8a3d-4c55-9a3e-2f7d5b0c9e11`);
  await page.reload();
  await expect(page.getByText('La partita non esiste o è finita.')).toBeVisible();
  await context.close();
});

test("the dealer's page keeps the same room after a reload", async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);

  await host.goto(APP);
  await host.getByRole('button', { name: 'Riprendi' }).click();
  await expect(host.getByRole('button', { name: 'Menu' })).toBeVisible();
  await openSharePanel(host);
  await expect(host.getByRole('textbox', { name: 'Link alla partita' })).toHaveValue(link);
  await context.close();
});

test('players who leave stay visible to the viewer', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const viewer = await context.newPage();
  const link = await startShared(host);

  await viewer.goto(link);
  await viewer.getByRole('button', { name: 'Bruno' }).click();
  await expect(balance(viewer)).toBeVisible();

  // The bank passes, then Anna leaves in "Chi entra, chi esce?"
  await host.getByRole('button', { name: 'Chiudi banco e passa il mazzo' }).click();
  await host.getByRole('button', { name: 'Chi entra, chi esce?' }).click();
  const panel = host.getByRole('dialog', { name: 'Chi entra, chi esce?' });
  await panel.getByRole('button', { name: 'Esce Anna' }).click();
  await panel.getByRole('button', { name: 'Fatto' }).click();

  await expect(viewer.getByText(/Usciti:.*Anna/)).toBeVisible();
  await context.close();
});

test('stopping sharing ends the room for the viewer', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const viewer = await context.newPage();
  const link = await startShared(host);

  await viewer.goto(link);
  await viewer.getByRole('button', { name: 'Bruno' }).click();
  await expect(balance(viewer)).toBeVisible();

  await openSharePanel(host);
  await host.getByRole('button', { name: 'Smetti di condividere' }).click();
  await expect(viewer.getByText('La partita non esiste o è finita.')).toBeVisible();
  await context.close();
});

test('a new game is not shared without asking again', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await startShared(host);

  await host.getByRole('button', { name: 'Esci dalla partita' }).click();
  await host.getByRole('dialog', { name: 'Riepilogo della serata' }).getByRole('button', { name: 'Esci', exact: true }).click();
  await startGame(host, { players: ['Anna', 'Bruno'], ante: '0.20' });

  await host.getByRole('button', { name: 'Menu' }).click();
  const item = host.getByRole('menuitem', { name: /Condividi partita/ });
  await expect(item).toBeVisible();
  await expect(item).not.toContainText('in diretta');
  await item.click();
  const dialog = host.getByRole('dialog', { name: 'Condividi partita' });
  await expect(dialog.getByRole('button', { name: 'Condividi', exact: true })).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Link alla partita' })).toHaveCount(0);
  await context.close();
});

test('an unknown identity asks Chi sei? again', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const viewer = await context.newPage();
  const link = await startShared(host);

  const roomId = link.split('#/guarda/')[1];
  await viewer.goto(link);
  await expect(viewer.getByRole('heading', { name: 'Chi sei?' })).toBeVisible();
  await viewer.evaluate(id => localStorage.setItem('7-e-mezzo:chi-sei:' + id, 'giocatore-che-non-esiste'), roomId);
  await viewer.reload();
  await expect(viewer.getByRole('heading', { name: 'Chi sei?' })).toBeVisible();
  await context.close();
});

test('the share panel says so when it cannot load, and the game stays', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await startGame(host);
  await host.route('**/components/SharePanel.tsx*', route => route.abort());

  await host.getByRole('button', { name: 'Menu' }).click();
  await host.getByRole('menuitem', { name: 'Condividi partita' }).click();
  const dialog = host.getByRole('dialog', { name: 'Condividi partita' });
  await expect(dialog).toContainText('Controlla la connessione');
  await expect(host.getByTestId('pot-total')).toBeVisible();
  await dialog.getByRole('button', { name: 'Chiudi', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(host.getByText('Chi gioca', { exact: true })).toBeVisible();
  await context.close();
});

test('the dealer is told when the network drops', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await startShared(host);
  await openSharePanel(host);
  const status = host.getByTestId('share-status');
  await expect(status).toHaveText('In diretta');

  await context.setOffline(true);
  await expect(status).toContainText('Sei senza rete');
  await context.setOffline(false);
  await expect(status).toHaveText('In diretta');
  await context.close();
});
