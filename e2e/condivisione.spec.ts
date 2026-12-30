import { test, expect } from '@playwright/test';
import { allowBanco, APP, balance, challengerWins, dealerWins, fromMenu, menuItem, newContext, openSharePanel, potOf, roomIdOf, setBet, startGame, startShared, watchAs } from './helpers';

test('a player watches the table live', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const viewer = await context.newPage();

  // 4 players (Giocatore 1, Giocatore 2, Anna, Bruno), ante 0,20: pot 0,80
  const link = await startShared(host);
  expect(link).toContain('#/partecipa/');

  await viewer.goto(link);
  await expect(viewer.getByRole('heading', { name: 'Chi sei?' })).toBeVisible();
  await viewer.getByRole('button', { name: 'Giocatore 2' }).click();   // the first challenger: the dealer's hand moves this balance
  await expect(balance(viewer)).toHaveText('−0,20 €');
  await expect(potOf(viewer)).toHaveText('0,80 €');
  await expect(viewer.getByTestId('watch-status')).toContainText('In diretta');

  // The host plays a hand: the viewer's own balance and the pot move without reloading the viewer
  await host.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await dealerWins(host).click();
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
  await allowBanco(context);
  const host = await context.newPage();
  const viewer = await context.newPage();
  const link = await startShared(host);
  await viewer.goto(link);
  await viewer.getByRole('button', { name: 'Giocatore 2' }).click();

  // The first challenger takes the whole pot (0,80 €): the bank is broken
  for (let i = 0; i < 4; i++) await host.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await challengerWins(host).click();
  await expect(potOf(viewer)).toHaveText('0,00 €');
  await expect(viewer.getByText(/SBANCATO!/)).toBeVisible();
  await expect(viewer.getByText('+0,80 €', { exact: true })).toHaveCount(1);

  await fromMenu(host, 'Storico');
  const history = host.getByRole('dialog', { name: 'Storico' });
  await expect(history.getByText(/SBANCATO!/)).toBeVisible();
  await expect(history.getByText('+0,80 €', { exact: true })).toHaveCount(1);
  await context.close();
});

test('the pieces in the plate travel with the pot, for the phones that come later', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const room = roomIdOf(await startShared(host)); // four antes of 0,20: four coins, not 50 + 20 + 10
  const coins = () => host.evaluate(key => JSON.parse(JSON.parse(localStorage.getItem(key)!).json).coins, `7-e-mezzo:canale-locale:${room}`);
  await expect.poll(coins).toEqual([20, 20, 20, 20]);
  await setBet(host, '0.20');
  await dealerWins(host).click();
  await expect.poll(coins).toEqual([20, 20, 20, 20, 20]);
  await host.getByRole('button', { name: "Annulla l'ultima mossa" }).click();
  await expect.poll(coins).toEqual([20, 20, 20, 20]);
  // A reloaded page starts again from the pot, and says so
  await host.reload();
  await host.getByRole('button', { name: /Riprendi/ }).click();
  await expect.poll(coins).toEqual([50, 20, 10]);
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

  // "Non sei Anna?" asks again
  await viewer.getByRole('button', { name: 'Non sei Anna?' }).click();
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

  await fromMenu(host, 'Chiudi la serata');
  await host.getByRole('dialog', { name: 'Riepilogo della serata' }).getByRole('button', { name: 'Chiudi la serata' }).click();
  await expect(viewer.getByText('La partita non esiste o è finita.')).toBeVisible();
  await context.close();
});

test('a link sent when the page was called "guarda" still opens its game', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const viewer = await context.newPage();
  const link = await startShared(host);

  await viewer.goto(link.replace('#/partecipa/', '#/guarda/'));
  await expect(viewer.getByRole('heading', { name: 'Chi sei?' })).toBeVisible();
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
  await host.getByRole('button', { name: 'Chiudi banco e passa la matta' }).click();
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

  await fromMenu(host, 'Chiudi la serata');
  await host.getByRole('dialog', { name: 'Riepilogo della serata' }).getByRole('button', { name: 'Chiudi la serata' }).click();
  await startGame(host); // the same names, proposed again

  await host.getByRole('button', { name: 'Menu' }).click();
  const item = menuItem(host, /Condividi partita/);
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

  const roomId = link.split('#/partecipa/')[1];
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

  await fromMenu(host, 'Condividi partita');
  const dialog = host.getByRole('dialog', { name: 'Condividi partita' });
  await expect(dialog).toContainText('Controlla la connessione');
  await expect(host.getByTestId('pot-total')).toBeVisible();
  await dialog.getByRole('button', { name: 'Chiudi', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(host.getByRole('group', { name: 'Chi gioca' })).toBeVisible();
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

// A change of hash alone keeps the same page: the game screen must not come back as it was before
test("opening the watch link in the dealer's own tab and going back keeps the game", async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  await host.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await dealerWins(host).click();
  await expect(host.getByTestId('pot-total')).toHaveText('1,00 €');

  await host.goto(link);
  await expect(host.getByRole('heading', { name: 'Chi sei?' })).toBeVisible();
  await host.goBack();

  // Whatever screen comes back, the saved game still has the hand
  const resume = host.getByRole('button', { name: 'Riprendi' });
  await expect(resume.or(host.getByRole('button', { name: 'Menu' }))).toBeVisible();
  const savedPot = () =>
    host.evaluate(() => (JSON.parse(localStorage.getItem('7-e-mezzo:partita')!) as { state: { pot: number } }).state.pot);
  expect(await savedPot()).toBe(1);

  await resume.click();
  await expect(host.getByTestId('pot-total')).toHaveText('1,00 €');
  await expect(host.getByRole('button', { name: "Annulla l'ultima mossa" })).toBeEnabled();
  expect(await savedPot()).toBe(1);
  await context.close();
});

test('the phone says who is playing, how much and who is next', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host); // Giocatore 1 deals; then Giocatore 2, Anna, Bruno
  const anna = await watchAs(context, link, 'Anna');
  const box = anna.getByRole('status').filter({ hasText: /Sta giocando|matta/ });
  await expect(box).toHaveText('Sta giocando Giocatore 2sta puntando… · poi tocca a te');
  await setBet(host, '0,40');
  await expect(box).toContainText('sta puntando 0,40 € · poi tocca a te');
  await dealerWins(host).click();
  await expect(anna.getByRole('heading', { name: /^Tocca a te!/ })).toBeVisible();
  await expect(box).toHaveCount(0);
  await setBet(host, '0,20');
  await dealerWins(host).click();
  await expect(box).toContainText('Sta giocando Bruno');
  await expect(box).toContainText('poi tocca a Giocatore 2'); // the next giro
  await host.getByRole('button', { name: 'Chiudi banco e passa la matta' }).click();
  await expect(box).toContainText('Giocatore 2 è la matta');
  await context.close();
});

test('the plate is on the phone too, and can be put away for good', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const viewer = await watchAs(context, link, 'Anna');
  await viewer.setViewportSize({ width: 360, height: 740 });
  const plate = viewer.getByTestId('watch-table');
  const seats = plate.getByTestId('seat');
  await expect(seats).toHaveCount(4);
  await expect(seats.nth(2)).toContainText('Tu');
  await expect(plate.getByRole('button')).toHaveCount(0); // only to be looked at
  await expect(plate.getByTestId('pot-total')).toHaveText('0,80 €');
  await expect(viewer.locator('canvas').first()).toBeAttached();
  // Where the coins are, against the plate: they follow it, also when the text above it takes another line
  const coins = () => viewer.evaluate(() => {
    const c = document.querySelector('canvas');
    if (!c?.width) return null;
    const k = c.width / innerWidth;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    const p = document.querySelector('[style*="aspect-ratio"]')!.getBoundingClientRect();
    let n = 0, out = 0;
    for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) {
      if (d[(y * c.width + x) * 4 + 3] < 200) continue;
      n++;
      if (Math.hypot(x / k - p.left - p.width / 2, y / k - p.top - p.height / 2) > p.width / 2) out++;
    }
    return { painted: n > 50, out: out > 20 };
  });
  await expect.poll(coins).toEqual({ painted: true, out: false });

  await viewer.getByRole('button', { name: 'Nascondi piatto' }).click();
  await expect(plate).toHaveCount(0);
  await expect(viewer.locator('canvas')).toHaveCount(0); // nothing goes on drawing
  await expect(potOf(viewer)).toHaveText('0,80 €');
  // The others are listed, with whole and readable balances; the own one is at the top
  const others = viewer.getByTestId('card-balance');
  await expect(others).toHaveCount(3);
  expect(await others.evaluateAll(all => all.filter(el => el.scrollWidth > el.clientWidth || parseFloat(getComputedStyle(el).fontSize) < 14).length)).toBe(0);
  await viewer.reload();
  await expect(viewer.getByRole('button', { name: 'Mostra piatto' })).toBeVisible();
  await expect(plate).toHaveCount(0);
  await viewer.getByRole('button', { name: 'Mostra piatto' }).click();
  await expect.poll(coins).toEqual({ painted: true, out: false });
  // On your turn the keys take its place
  await setBet(host, '0,20');
  await dealerWins(host).click();
  await expect(viewer.getByRole('button', { name: /^Punta almeno/ })).toBeInViewport({ ratio: 1 });
  await expect(plate).toHaveCount(0);
  await context.close();
});
