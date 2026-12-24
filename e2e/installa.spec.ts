// «Installa l'app». The browser's own offer cannot be answered from a test: a made-up one stands in for it.
import { expect, test, type Page } from '@playwright/test';
import { BUILT } from '../playwright.config';
import { APP, openSetup, startGame } from './helpers';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const install = (page: Page) => page.getByRole('button', { name: "Installa l'app" });

const offer = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { asked?: number };
  w.asked ??= 0;
  dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => { w.asked!++; } }));
});

test('the button comes with the browser\'s offer, and one tap uses it', async ({ page }) => {
  await openSetup(page);
  await expect(install(page)).toHaveCount(0);
  await offer(page);
  expect((await install(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await install(page).click();
  expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(1);
  await expect(install(page)).toHaveCount(0);
  await offer(page); // the browser offers again after a no
  await expect(install(page)).toBeVisible();
});

test('on an iPhone the button gives the steps, on a small screen too', async ({ browser }) => {
  const context = await browser.newContext({ userAgent: IPHONE, viewport: { width: 320, height: 480 }, hasTouch: true });
  const page = await context.newPage();
  await openSetup(page);
  await install(page).click();
  const steps = page.getByRole('dialog', { name: "Installa l'app" });
  await expect(steps.getByRole('listitem')).toHaveCount(3);
  await expect(steps.getByText('Aggiungi alla schermata Home')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.keyboard.press('Escape');
  await expect(steps).toHaveCount(0);
  await expect(install(page)).toBeFocused();
  await context.close();
});

test('not offered over a saved game, nor to who follows a link', async ({ browser }) => {
  const context = await browser.newContext({ userAgent: IPHONE });
  const page = await context.newPage();
  await startGame(page);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Riprendi' })).toBeVisible();
  await expect(install(page)).toHaveCount(0);
  await page.goto(`${APP}#/partecipa/sbagliato`);
  await expect(page.getByText('Questo link non è valido.')).toBeVisible();
  await expect(install(page)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Vai alla schermata iniziale' })).toHaveCount(0);
  await context.close();
});

test('in the installed app: no button, and a way out of a dead link', async ({ browser }) => {
  const context = await browser.newContext({ userAgent: IPHONE });
  await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  const page = await context.newPage();
  await page.goto(`${APP}#/partecipa/sbagliato`);
  await page.getByRole('link', { name: 'Vai alla schermata iniziale' }).click();
  await expect(page.getByRole('heading', { name: 'Chi gioca' })).toBeVisible();
  await expect(install(page)).toHaveCount(0);
  await context.close();
});

test('Chromium finds nothing wrong with the published app', async ({ page }) => {
  await page.goto(BUILT);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  const cdp = await page.context().newCDPSession(page);
  const manifest = await cdp.send('Page.getAppManifest');
  expect(manifest.url).toBe(`${BUILT}manifest.webmanifest`);
  expect(manifest.errors).toEqual([]);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  // A test's own window is private, and there nothing can be installed
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito')).toEqual([]);
});
