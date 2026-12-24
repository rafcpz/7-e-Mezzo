// The table: its shape through the phases of the game, and the WebGPU drawing. WebGPU runs here on a
// software GPU, small and quick ('prova'); how it looks and how fast it is are checked on real phones.
import { test, expect, type Page } from '@playwright/test';
import { setAnte } from './helpers';

const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
test.use({
  // The headless shell, Playwright's default, may lose the device when WebGPU draws on the page: the full one does not
  channel: process.env.PLAYWRIGHT_CHANNEL || (chromiumPath ? undefined : 'chromium'),
  launchOptions: {
    executablePath: chromiumPath,
    args: [
      '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-webgpu-adapter=swiftshader',
      // The page is put together on Chromium's own software driver too. 'vulkan' looks for one on the machine: without it
      // there is no device, or the page is put together without the GPU and the WebGPU canvas stays out of the screenshots.
      // On Windows the page is put together with Direct3D: with 'vulkan' the device is lost at the first drawing
      ...(process.platform === 'win32' ? [] : ['--use-angle=swiftshader']),
    ],
  },
});

const collect = (page: Page) => page.getByRole('button', { name: /Raccogli le puntate/ }).click();
const surface = (page: Page) => page.getByTestId('table-canvas');
const pot = (page: Page) => page.getByTestId('pot-total');
const root = (page: Page) => page.locator('.game-root');

async function start(page: Page, graphics: '2d' | 'prova', ante = '3,50') {
  // Kept across reloads: only the first load writes the settings
  await page.addInitScript(g => { localStorage.setItem('7-e-mezzo:grafica', g); }, graphics);
  await page.goto('/7-e-Mezzo/');
  await setAnte(page, ante);
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
}
async function still(page: Page) {
  // In development React mounts twice: the first mount's canvas goes only when its device is ready, maybe last
  await expect(surface(page)).toHaveCount(1, { timeout: 40_000 });
  await expect(surface(page)).toHaveAttribute('data-still', 'true', { timeout: 40_000 });
}
// Average colour of the plate's upper part on screen, where no coin ever lies
async function plateColour(page: Page) {
  const box = (await page.locator('[style*="aspect-ratio"]').boundingBox())!;
  const shot = await page.screenshot({ clip: { x: box.x + box.width * .4, y: box.y + box.height * .1, width: box.width * .2, height: 8 } });
  return page.evaluate(async b64 => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const g = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    g.drawImage(image, 0, 0);
    const d = g.getImageData(0, 0, image.width, image.height).data, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i++) if (i % 4 < 3) sum[i % 4] += d[i];
    return sum.map(v => v / (d.length / 4));
  }, shot.toString('base64'));
}

for (const [width, height] of [[360, 590], [390, 780], [320, 740]]) {
  test(`the table keeps its shape and its place through the game (${width} x ${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await start(page, '2d', '0,20');
    const shape = async () => {
      await page.waitForTimeout(150); // the table follows a change of room one frame later
      return page.evaluate(() => ['.flat-table > div', '[style*="aspect-ratio"]'].map(s => {
      const { left, top, width, height } = document.querySelector(s)!.getBoundingClientRect();
      return { left, top: top + scrollY, width, height };
      }));
    };
    await page.getByRole('button', { name: 'Va bene così' }).click(); // the reduced-motion notice takes room
    const first = await shape();
    const [table, plate] = first;
    expect(plate.top).toBeGreaterThan(table.top);
    expect(plate.top + plate.height).toBeLessThan(table.top + table.height);
    await collect(page);
    expect(await shape()).toEqual(first);
    await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
    expect(await shape()).toEqual(first);
    await page.getByRole('button', { name: /Vince il banco/ }).click();
    await page.getByRole('button', { name: /Chiudi banco/ }).click();
    await expect(page.getByRole('button', { name: 'Chi entra, chi esce?' })).toBeVisible();
    expect(await shape()).toEqual(first);
    // The last giri of the dealer, with the big «Chiudi banco»
    await collect(page);
    for (let giro = 0; giro < 3; giro++) {
      await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
      await page.getByRole('button', { name: /Vince il banco/ }).click();
    }
    await expect(page.getByRole('button', { name: /giro finito/ })).toBeVisible();
    expect(await shape()).toEqual(first);
    // The typed field stays open from one bank to the next: its room is kept too
    await page.getByRole('button', { name: 'Altro' }).click();
    const typing = await shape();
    await page.getByRole('button', { name: /Chiudi banco/ }).click();
    await expect(page.getByRole('button', { name: 'Chi entra, chi esce?' })).toBeVisible();
    expect(await shape()).toEqual(typing);
  });
}

test('the WebGPU table takes over, comes to rest and changes light', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || /Table drawing/.test(m.text())) errors.push(m.text()); });
  await start(page, 'prova');
  await expect(root(page)).toHaveAttribute('data-light', 'alogena', { timeout: 40_000 });
  await collect(page);
  await expect(pot(page)).toHaveText('7,00 €');
  await still(page);
  const warm = await plateColour(page);

  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('menuitemradio', { name: 'Lampada alogena' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('menu')).not.toContainText(/kelvin|\d{4} ?K/i);
  await page.getByRole('menuitemradio', { name: 'Luce diffusa' }).click();
  await expect(root(page)).toHaveAttribute('data-light', 'diffusa');
  await page.waitForTimeout(300);
  await still(page);
  const plain = await plateColour(page);
  // Porcelain in every channel: the WebGPU plate is in the screenshot, not the green felt under a canvas that is missing
  for (const colour of [warm, plain]) expect(Math.min(...colour)).toBeGreaterThan(150);
  expect(warm[0] / warm[2]).toBeGreaterThan(plain[0] / plain[2] + .03); // redder under the halogen lamp

  // The choice is kept
  await page.reload();
  await page.getByRole('button', { name: 'Riprendi' }).click();
  await expect(root(page)).toHaveAttribute('data-light', 'diffusa', { timeout: 40_000 });
  await expect(pot(page)).toHaveText('7,00 €');
  expect(errors).toEqual([]);
});

test('a lost device brings the 2D table back, is tried once more, then left alone', async ({ page }) => {
  test.setTimeout(120_000);
  // Keeps hold of the devices the app asks for, to lose them
  await page.addInitScript(() => {
    const devices: GPUDevice[] = [];
    Object.assign(window, { devices });
    const ask = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = async function (...a) { const d = await ask.apply(this, a); devices.push(d); return d; };
  });
  // All of them: in development React mounts twice, and the first mount's device may arrive last
  const lose = () => page.evaluate(() => {
    const devices = (window as unknown as { devices: GPUDevice[] }).devices.splice(0);
    for (const d of devices) d.destroy();
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, 'prova');
  await expect(root(page)).toHaveAttribute('data-light', 'alogena', { timeout: 40_000 });
  await lose();
  await expect(root(page)).not.toHaveAttribute('data-light', /./, { timeout: 5_000 });
  await collect(page);
  await expect(pot(page)).toHaveText('7,00 €');
  await expect(root(page)).toHaveAttribute('data-light', 'alogena', { timeout: 40_000 });
  await lose();
  await expect(root(page)).not.toHaveAttribute('data-light', /./, { timeout: 5_000 });
  await page.waitForTimeout(1500);
  await expect(surface(page)).toHaveCount(0);
  // The 2D canvas has its coins back, and there is no light to choose
  expect(await page.evaluate(() => {
    const c = document.querySelector('canvas')!;
    return c.width > 100 && c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 128);
  })).toBe(true);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByText('Luce del tavolo')).toHaveCount(0);
});

test('an error while drawing brings the 2D table back, and the game goes on', async ({ page }) => {
  test.setTimeout(90_000);
  await start(page, 'prova');
  await expect(root(page)).toHaveAttribute('data-light', 'alogena', { timeout: 40_000 });
  await page.evaluate(() => { GPUQueue.prototype.submit = () => { throw new Error('test'); }; });
  await collect(page);
  await expect(root(page)).not.toHaveAttribute('data-light', /./, { timeout: 5_000 });
  await expect(pot(page)).toHaveText('7,00 €');
  await expect(surface(page)).toHaveCount(0, { timeout: 30_000 });
  // The coins still fly and land: the next move is drawn too
  await page.getByRole('button', { name: 'Annulla' }).click();
  await expect(pot(page)).toHaveText('0,00 €');
});

test('coming back to the page draws the table again', async ({ page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, 'prova');
  await expect(root(page)).toHaveAttribute('data-light', 'alogena', { timeout: 40_000 });
  await still(page);
  await page.waitForTimeout(800); // after the change of drawing
  await still(page);
  await page.evaluate(() => {
    const w = window as unknown as { sent: number }, submit = GPUQueue.prototype.submit;
    w.sent = 0;
    GPUQueue.prototype.submit = function (...a) { w.sent++; return submit.apply(this, a); };
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as { sent: number }).sent)).toBeGreaterThan(0);
});
