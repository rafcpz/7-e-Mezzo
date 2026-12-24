// The first screen: how to play, who plays, the rules in a line, and the button to start always in reach.
import { expect, test, type Page } from '@playwright/test';
import { addPlayer, menuItem, nameFields, openSetup } from './helpers';

const PHONE = { width: 390, height: 664 };
const start = (page: Page) => page.getByRole('button', { name: 'Inizia partita' });
const mode = (page: Page, name: string) => page.getByRole('radio', { name });
const names = (page: Page) => nameFields(page).evaluateAll(fields => fields.map(f => (f as HTMLInputElement).value || (f as HTMLInputElement).placeholder));
const leave = async (page: Page) => {
  await page.reload();
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByRole('button', { name: 'Sì, nuova partita' }).click();
};

for (const [width, height] of [[320, 480], [360, 590], [375, 812], [667, 375], [1024, 768]] as const) {
  test(`every player is in the page and every control is big enough (${width} x ${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSetup(page);
    const check = async () => {
      await expect(start(page)).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => ({
        // A list that scrolls inside the page hides players and nothing says so
        scrolling: [...document.querySelectorAll('.setup *')].filter(el => /auto|scroll/.test(getComputedStyle(el).overflowY)).length,
        small: [...document.querySelectorAll('.setup :is(button, input)')].filter(el => el.getBoundingClientRect().width < 44 || el.getBoundingClientRect().height < 44)
          .map(el => el.getAttribute('aria-label') ?? el.textContent),
        cutNames: [...document.querySelectorAll<HTMLInputElement>('.setup-players input')].filter(i => i.scrollWidth > i.clientWidth).map(i => i.value),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }))).toEqual({ scrolling: 0, small: [], cutNames: [], overflow: 0 });
    };
    await check();
    for (const name of ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena', 'Fabio']) await addPlayer(page, name);
    await check();
    await page.getByRole('button', { name: 'Riordina' }).click();
    await check();
    // The page scrolls to its end above the button, not under it
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const add = (await page.getByRole('button', { name: 'Aggiungi un giocatore' }).boundingBox())!;
    expect(add.y + add.height).toBeLessThanOrEqual(await page.locator('.setup-footer').evaluate(el => el.getBoundingClientRect().top));
  });
}

test('alone: one tap and three opponents are there, and the names come back next time', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openSetup(page);
  await nameFields(page).first().fill('Anna');
  await nameFields(page).first().press('Enter');
  await expect(nameFields(page).nth(1)).toBeFocused();
  await page.keyboard.type('Bruno');
  await start(page).click();
  await leave(page);
  expect(await names(page)).toEqual(['Anna', 'Bruno']);

  await mode(page, 'Gioco da solo').click();
  await expect(nameFields(page)).toHaveCount(4);
  await expect(page.getByRole('img', { name: "giocatore dell'app" })).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Rimuovi Giocatore 1' })).toHaveCount(0); // it is you
  await nameFields(page).first().fill('Anna');
  const table = await names(page);
  await start(page).click();
  await expect(page.getByRole('button', { name: /Raccogli le imposte/ })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0); // nothing to share
  await leave(page);
  await expect(mode(page, 'Gioco da solo')).toBeChecked();
  expect(await names(page)).toEqual(table);
  // The friends are still there
  await mode(page, 'Ho un mazzo di carte').click();
  expect(await names(page)).toEqual(['Anna', 'Bruno']);
});

test('the rules: a line on a phone, a panel to change them', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openSetup(page);
  const line = page.getByRole('button', { name: /Cambia$/ });
  await expect(line).toContainText('Imposta 0,20 € · 3 giri per mazziere');
  await expect(line).toContainText('Al primo giro non si chiama «banco»');
  await line.click();
  const panel = page.getByRole('dialog', { name: 'Regole della partita' });
  const other = panel.getByRole('textbox', { name: 'Altra imposta in euro' });
  await other.pressSequentially('0,50'); // on the way it is also a preset: the field keeps it
  await expect(other).toHaveValue('0,50');
  await other.fill('0,3');
  await panel.getByRole('button', { name: '1', exact: true }).click();
  await panel.getByRole('switch', { name: 'Chiamare «banco» al primo giro' }).click();
  await panel.getByRole('button', { name: 'Fatto', exact: true }).click();
  await expect(line).toContainText('Imposta 0,30 € · 1 giro per mazziere');
  await expect(line).toContainText('Al primo giro si può chiamare «banco»');
  await line.click();
  await expect(other).toHaveValue('0,3');
  await other.fill('0');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alert')).toHaveText("L'imposta deve essere maggiore di zero");
  await expect(start(page)).toBeDisabled();
  await line.click();
  await other.fill('');
  await panel.getByRole('button', { name: 'Fatto', exact: true }).click();
  await expect(line).toContainText('Imposta 0,20 €');
  await start(page).click();
  await expect(page.getByRole('button', { name: 'Raccogli le imposte · 0,40 €' })).toBeVisible();
});

test('where there is room the rules are always open', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openSetup(page);
  await expect(page.getByRole('heading', { name: 'Regole della partita' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Cambia$/ })).toHaveCount(0);
});

test('two players cannot have the same name', async ({ page }) => {
  await openSetup(page);
  const taken = page.getByRole('alert').filter({ hasText: "C'è già un giocatore con questo nome." });
  await addPlayer(page, ' giocatore 1 ');
  await expect(taken).toBeVisible();
  await expect(start(page)).toBeDisabled();
  await nameFields(page).last().fill('Anna');
  await expect(taken).toHaveCount(0);
  await nameFields(page).nth(1).fill('ANNA');
  await expect(taken).toBeVisible();
  await expect(nameFields(page).nth(1)).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('button', { name: 'Rimuovi Anna', exact: true }).click();
  await expect(start(page)).toBeEnabled();
});

test('the arrows keep the focus while a player moves', async ({ page }) => {
  await openSetup(page);
  await addPlayer(page, 'Anna');
  await page.getByRole('button', { name: 'Riordina' }).click();
  const down = page.getByRole('button', { name: 'Sposta giù Giocatore 1' });
  await down.click();
  expect(await names(page)).toEqual(['Giocatore 2', 'Giocatore 1', 'Anna']);
  await expect(down).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await names(page)).toEqual(['Giocatore 2', 'Anna', 'Giocatore 1']);
  await expect(page.getByRole('button', { name: 'Sposta su Giocatore 1' })).toBeFocused(); // at the end only up is left
});

test('who plays on this phone is said before starting, and proposed again', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openSetup(page);
  const row = page.getByRole('button', { name: /^Su questo telefono gioca/ });
  const panel = page.getByRole('dialog', { name: 'Chi gioca su questo telefono?' });
  await expect(row).toContainText('nessuno');
  await nameFields(page).first().fill('Anna');
  await row.click();
  await expect(panel.getByRole('button', { name: 'Nessuno: fa solo da tavolo' })).toHaveAttribute('aria-pressed', 'true');
  await panel.getByRole('button', { name: 'Giocatore 2' }).click();
  await expect(panel).toBeHidden();
  await expect(row).toContainText('Giocatore 2');
  await start(page).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(menuItem(page, /^Io sono/)).toContainText('Giocatore 2');
  await page.keyboard.press('Escape');
  await leave(page);
  await expect(row).toContainText('Giocatore 2');

  // Who goes away does not play here any more
  await addPlayer(page, 'Bruno');
  await page.getByRole('button', { name: 'Rimuovi Giocatore 2' }).click();
  await expect(row).toContainText('nessuno');
  await start(page).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(menuItem(page, /^Io sono/)).toContainText('nessuno');
  await page.keyboard.press('Escape');
  await leave(page);

  // The app's players are not offered, and alone there is nothing to ask
  await mode(page, 'Uso le carte in app').click();
  await page.getByRole('button', { name: "Aggiungi un avversario dell'app" }).click();
  await row.click();
  await expect(panel.locator('[aria-pressed]')).toHaveText(['Anna', 'Bruno', 'Nessuno: fa solo da tavolo']);
  await page.keyboard.press('Escape');
  await mode(page, 'Gioco da solo').click();
  await expect(row).toHaveCount(0);
});
