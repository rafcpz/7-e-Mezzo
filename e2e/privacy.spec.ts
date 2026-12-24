// «Privacy e licenze»: reachable by whoever gives data to the app, without disturbing the game.
import { expect, test } from '@playwright/test';
import { BUILT } from '../playwright.config';
import { APP, balance, newContext, newPhone, openSetup, startGame, startShared, watchAs } from './helpers';

const LINK = { name: 'Privacy e licenze' };

test('from the setup it opens beside the names being typed', async ({ page, context }) => {
  await openSetup(page);
  await expect(page.getByText('non gestisce denaro')).toBeVisible();
  await page.getByPlaceholder('Nome nuovo giocatore...').fill('Ann');
  const [privacy] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', LINK).click()]);
  await expect(privacy.getByRole('heading', { name: 'Privacy e licenze' })).toBeVisible();
  await expect(privacy.getByText('chiudi questa scheda')).toBeVisible();
  await expect(privacy.getByRole('heading', { name: 'Solo un gioco' })).toBeVisible();
  await expect(privacy.getByText('Il titolare del trattamento è Raffaele Capozzi.')).toBeVisible();
  await expect(privacy.getByRole('heading', { name: 'I tuoi diritti' })).toBeVisible();
  await expect(page.getByPlaceholder('Nome nuovo giocatore...')).toHaveValue('Ann');
});

test('it fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(`${APP}#/privacy`);
  await expect(page.getByRole('heading', { name: 'Privacy e licenze' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('whoever shares and whoever opens the link are told, and can read it', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const phone = await newPhone(context, link);
  await expect(phone.getByText(/Google Firebase/)).toBeVisible();
  await expect(phone.getByRole('link', LINK)).toBeVisible();
  await phone.close();
  const viewer = await watchAs(context, link, 'Anna');
  const [privacy] = await Promise.all([context.waitForEvent('page'), viewer.getByRole('link', LINK).click()]);
  await expect(privacy.getByRole('heading', { name: 'Privacy e licenze' })).toBeVisible();
  await expect(balance(viewer)).toBeVisible();
  await context.close();
});

test('a game left for this page is offered again', async ({ page }) => {
  await startGame(page);
  await page.evaluate(() => { location.hash = '#/privacy'; });
  await expect(page.getByRole('heading', { name: 'Privacy e licenze' })).toBeVisible();
  await page.getByRole('button', { name: 'Indietro' }).click();
  await expect(page.getByRole('button', { name: 'Riprendi' })).toBeVisible();
});

test('the published app carries the licences of what it is made of', async ({ page, request }) => {
  await page.goto(`${BUILT}#/privacy`);
  const texts: string[] = [];
  for (const name of ['componenti software', 'caratteri e altri componenti']) {
    const href = await page.getByRole('link', { name }).getAttribute('href');
    const answer = await request.get(new URL(href!, BUILT).href);
    expect(answer.headers()['content-type']).toContain('text/plain');
    texts.push(await answer.text());
  }
  for (const part of ['react-dom', 'zustand', 'lucide-react', 'idb']) expect(texts[0]).toContain(`## ${part} - `);
  for (const part of ['Figtree Project Authors', 'Bodoni Moda Project Authors', 'Kazuhiko Arase', 'Tailwind', 'Apache License']) expect(texts[1]).toContain(part);
});
