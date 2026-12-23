// The built app, with its service worker: after one visit it opens and plays without a network.
import { expect, test } from '@playwright/test';
import { BUILT } from '../playwright.config';

test('alone against the app, with the network gone since before the page opens', async ({ browser }) => {
  const context = await browser.newContext();
  const first = await context.newPage();
  await first.goto(BUILT);
  await first.evaluate(async () => { await navigator.serviceWorker.ready; });
  await first.close();

  await context.setOffline(true);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BUILT);
  await page.getByRole('radio', { name: /Con le carte dell'app/ }).click();
  await page.getByRole('button', { name: 'Rimuovi Giocatore 2' }).click();
  await page.getByRole('button', { name: "Aggiungi un giocatore dell'app" }).click();
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  const hands = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('7-e-mezzo:partita')!).state.logs.filter((l: { type: string }) => l.type === 'win' || l.type === 'loss').length);
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  // A hand with the person's bank, one with the app player's
  for (let bank = 0; bank < 2; bank++) {
    const before = await hands();
    await button(/Raccogli le puntate/).click();
    if (bank === 0) await button(/^Dai le carte/).click();
    await expect(async () => {
      for (const move of [button('Punta 0,20 €'), button('Imposta'), button('Sto')]) {
        if (await move.isVisible() && await move.isEnabled()) { await move.click({ timeout: 500 }); break; }
      }
      expect(await hands()).toBeGreaterThan(before);
    }).toPass({ timeout: 20_000, intervals: [200] });
    const close = button(/Chiudi banco/);
    if (bank === 0 && await close.isVisible()) await close.click(); // not after a sbancato
  }
  await page.reload();
  await expect(page.getByRole('button', { name: 'Riprendi' })).toBeVisible();
  expect(errors).toEqual([]);
  await context.close();
});

test('with a network the page is the published one, not the copy', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(BUILT);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.evaluate(async () => {
    for (const key of await caches.keys()) {
      await (await caches.open(key)).put(location.href, new Response('<p>copia vecchia</p>', { headers: { 'content-type': 'text/html' } }));
    }
  });
  await page.reload();
  await expect(page.getByText('Configurazione Tavolo')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('copia vecchia')).toBeVisible();
  await context.close();
});
