// The house rules: the 4s that can be burned and the redda, with the app's cards; «Banco senza pagare», with
// a real deck. Local channel: each page is one phone.
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { challengerWins, fromMenu, nameFields, newContext, openSetup, setBet, stackDeck, startGame, startShared, startWithCards, watchAs } from './helpers';

const houseRules = (on: Page | BrowserContext, rules: object) =>
  on.addInitScript(rules => {
    if (localStorage.getItem('7-e-mezzo:impostazioni')) return;
    localStorage.setItem('7-e-mezzo:impostazioni', JSON.stringify({
      sound: true, motion: 'auto', motionNoticeDismissed: false, light: 'alogena', cardSkin: 'gioco',
      lastGame: { ante: 0.2, rules: { allowAllInFirstGiro: false, giriPerDealer: 3, ...rules }, deck: 'nostro' },
    }));
  }, rules);
const panel = (page: Page, name: string) => page.getByRole('group', { name: `Carte di ${name}` });
const status = (page: Page) => page.getByTestId('card-status');
const burn = (page: Page) => page.getByRole('button', { name: 'Brucia il 4' });
const own = (page: Page) => page.getByRole('button', { name: /^La tua carta coperta/ });
const more = (page: Page) => page.getByRole('button', { name: 'Carta', exact: true });
const ante = (page: Page) => page.getByRole('button', { name: /^Imposta/ });
const stay = (page: Page) => page.getByRole('button', { name: 'Sto', exact: true });

async function iAm(page: Page, name: string) {
  await fromMenu(page, /^Io sono/);
  await page.getByRole('dialog', { name: 'Chi sei?' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
}

const center = async (what: Locator) => {
  const box = (await what.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Marco deals from the central phone, Anna has hers. */
async function marcoAndAnna(context: BrowserContext, deck: string[], central = 'Marco') {
  const host = await context.newPage();
  await stackDeck(host, deck);
  const link = await startWithCards(host);
  await iAm(host, central);
  const other = await watchAs(context, link, central === 'Marco' ? 'Anna' : 'Marco');
  return { host, other };
}

test('a 4 is burned from a phone, and by the dealer on the central one', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { burnFours: true });
  const { host, other: anna } = await marcoAndAnna(context, ['coppe-4', 'spade-4', 'bastoni-4', 'bastoni-6', 'coppe-5']);
  await host.getByRole('button', { name: 'Dai le carte ad Anna' }).click();
  await expect(anna.getByRole('img', { name: 'Quattro di coppe' })).toBeVisible();
  await expect(burn(host)).toHaveCount(0); // it is not up to Marco, who has a 4 too
  expect(await host.content()).not.toMatch(/Quattro|Brucia/);
  await burn(anna).click();
  await expect(anna.getByRole('img', { name: 'Quattro di bastoni' })).toBeVisible();
  await expect(host.getByText('Anna ha bruciato un 4')).toBeVisible();
  await burn(anna).click(); // another 4
  await expect(anna.getByRole('img', { name: 'Sei di bastoni' })).toBeVisible();
  await expect(burn(anna)).toHaveCount(0);
  await expect(host.getByText('Anna ha bruciato due 4')).toBeVisible();
  expect(await host.content()).not.toContain('Sei di bastoni');
  await ante(anna).click();
  await anna.getByRole('button', { name: /^Sto punti/ }).click();

  await expect(panel(host, 'Marco').getByRole('img', { name: 'Quattro di spade' })).toBeVisible();
  await burn(host).click();
  await expect(panel(host, 'Marco').getByRole('img', { name: 'Cinque di coppe' })).toBeVisible();
  await expect(burn(host)).toHaveCount(0);
  await expect(anna.getByText('Hai bruciato due 4 · Marco ha bruciato un 4')).toBeVisible();
  await expect(host.getByTestId('pot-total')).toHaveText('0,60 €'); // no money yet
  await stay(host).click();
  await expect(status(host)).toHaveText('Vince Anna: +0,20 €');
});

test('the central phone shows the key only while its player looks at a covered 4', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { burnFours: true });
  const { host, other: marco } = await marcoAndAnna(context, ['coppe-4', 'spade-7', 'bastoni-1'], 'Anna');
  await host.getByRole('button', { name: 'Dai tu le carte' }).click();
  await expect(host.getByText('Tieni premuto per guardarla')).toBeVisible();
  expect(await host.content()).not.toMatch(/Quattro|Bruc/);
  const { x, y } = await center(own(host));
  await host.mouse.move(x, y);
  await host.mouse.down();
  await expect(burn(host)).toBeVisible();
  await expect(host.getByText('Scivola sul tasto per bruciarlo')).toBeVisible();
  await host.mouse.up(); // let go where it was: nothing
  await expect(burn(host)).toHaveCount(0);
  await expect(host.getByText('38 carte nel mazzo')).toBeVisible();

  await host.mouse.down();
  await expect(burn(host)).toBeEnabled();
  const key = await center(burn(host));
  await host.mouse.move(key.x, key.y, { steps: 5 });
  await host.mouse.up();
  await expect(host.getByText('37 carte nel mazzo')).toBeVisible();
  await expect(marco.getByText('Anna ha bruciato un 4')).toBeVisible();
  expect(await marco.content()).not.toContain('Asso di bastoni');
  await host.mouse.move(x, y);
  await host.mouse.down();
  await expect(host.getByRole('img', { name: 'Asso di bastoni' })).toBeVisible();
  await expect(burn(host)).toHaveCount(0);
  await host.mouse.up();
});

test('another finger can press the key while the card is held', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 }, storageState: { cookies: [], origins: [] } });
  await context.addInitScript(() => localStorage.setItem('7-e-mezzo:canale', 'locale'));
  await context.addInitScript(() => localStorage.setItem('7-e-mezzo:grafica', '2d'));
  await houseRules(context, { burnFours: true });
  const { host } = await marcoAndAnna(context, ['coppe-4', 'spade-7', 'bastoni-1'], 'Anna');
  await host.getByRole('button', { name: 'Dai tu le carte' }).click();
  await expect(host.getByText('38 carte nel mazzo')).toBeVisible();
  const touch = await context.newCDPSession(host);
  const card = { ...(await center(own(host))), id: 1 };
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [card] });
  await expect(burn(host)).toBeEnabled();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [card, { ...(await center(burn(host))), id: 2 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(host.getByText('37 carte nel mazzo')).toBeVisible();
});

test('going over with a 4 burns it by itself, and one goes on with the others', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { burnFours: true });
  const { host, other: anna } = await marcoAndAnna(context, ['coppe-4', 'spade-4', 'bastoni-7', 'coppe-6']);
  await host.getByRole('button', { name: 'Dai le carte ad Anna' }).click();
  await ante(anna).click();
  await anna.getByRole('button', { name: /^Carta punti/ }).click();
  await expect(anna.getByText('Hai bruciato un 4')).toBeVisible();
  await expect(status(anna)).toHaveText('Tocca a te!');
  await expect(burn(anna)).toHaveCount(0);
  const hers = anna.getByRole('group', { name: 'Le tue carte' });
  await expect(hers.locator('.card-slot')).toHaveCount(1); // the 4 is gone
  for (const cards of [hers, panel(host, 'Anna')]) await expect(cards.getByRole('img', { name: 'Sette di bastoni' })).toBeVisible();
  await expect(panel(host, 'Anna')).toContainText('7'); // all face up: everybody knows
  await stay(anna).click();

  await more(host).click(); // the matta: 4 and 6
  await expect(host.getByText('Anna ha bruciato un 4 · Hai bruciato un 4')).toBeVisible();
  await expect(panel(host, 'Marco').locator('.card-slot')).toHaveCount(1);
  await stay(host).click();
  await expect(status(host)).toHaveText('Vince Anna: +0,20 €');
});

test('a 4 that has been drawn has its key on the central phone too, and the covered card stays covered', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { burnFours: true });
  const { host, other: marco } = await marcoAndAnna(context, ['coppe-3', 'spade-7', 'bastoni-4'], 'Anna');
  await host.getByRole('button', { name: 'Dai tu le carte' }).click();
  await ante(host).click();
  await host.getByRole('button', { name: /^Carta punti/ }).click();
  await expect(panel(marco, 'Anna').getByRole('img', { name: 'Quattro di bastoni' })).toBeVisible();
  await burn(host).click();
  await expect(marco.getByText('Anna ha bruciato un 4')).toBeVisible();
  await expect(burn(host)).toHaveCount(0);
  await expect(own(host)).toBeVisible();
  expect(await marco.content()).not.toContain('Tre di coppe');
});

test('alone against the app the key is there only with a 4', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { burnFours: true });
  const page = await context.newPage();
  await stackDeck(page, ['coppe-4', 'spade-7', 'bastoni-6']);
  await openSetup(page);
  await page.getByRole('radio', { name: 'Uso le carte in app' }).click();
  await nameFields(page).first().fill('Anna');
  await page.getByRole('button', { name: 'Rimuovi Giocatore 2' }).click();
  await page.getByRole('button', { name: "Aggiungi un avversario dell'app" }).click();
  await nameFields(page).last().fill('Gino');
  await page.getByRole('button', { name: 'Riordina' }).click();
  await page.getByRole('button', { name: 'Sposta giù Anna' }).click(); // Gino deals
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
  await expect(page.getByRole('img', { name: 'Quattro di coppe' })).toBeVisible({ timeout: 8000 });
  await burn(page).click();
  await expect(page.getByRole('img', { name: 'Sei di bastoni' })).toBeVisible();
  await expect(burn(page)).toHaveCount(0);
});

/** What this phone sends from now on goes nowhere: with an error, or in silence. Returns the moves tried. */
const breakMoves = (page: Page, how: 'error' | 'silence') =>
  page.evaluate(how => {
    const w = window as unknown as { tried: string[]; mend: () => void };
    const real = Storage.prototype.setItem;
    w.tried = [];
    w.mend = () => { Storage.prototype.setItem = real; };
    Storage.prototype.setItem = function (key: string, value: string) {
      if (!key.includes(':mosse:')) return real.call(this, key, value);
      w.tried.push(JSON.parse(value).kind);
      if (how === 'error') throw new Error('no line');
    };
  }, how);

test('a bet that did not go, then a 4 burned: the keys come back', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { burnFours: true, allowAllInFirstGiro: true });
  const { host, other: anna } = await marcoAndAnna(context, ['coppe-4', 'spade-4', 'bastoni-6']);
  await host.getByRole('button', { name: 'Dai le carte ad Anna' }).click();
  await expect(burn(anna)).toBeEnabled();
  await breakMoves(anna, 'error');
  await anna.getByRole('button', { name: /^Bene banco/ }).click();
  await expect(anna.getByText('Nessuna risposta dal telefono al centro: riprova')).toBeVisible();
  await anna.evaluate(() => (window as unknown as { mend: () => void }).mend());
  await burn(anna).click();
  await expect(anna.getByRole('img', { name: 'Sei di bastoni' })).toBeVisible();
  await ante(anna).click();
  await anna.getByRole('button', { name: /^Sto punti/ }).click();
  await expect(status(host)).toHaveText('Tocca a te!');
});

test('the key does nothing while it is off, under a second finger too', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { burnFours: true, allowAllInFirstGiro: true });
  const { host, other: anna } = await marcoAndAnna(context, ['coppe-4', 'spade-4', 'bastoni-6']);
  await host.getByRole('button', { name: 'Dai le carte ad Anna' }).click();
  await expect(burn(anna)).toBeEnabled();
  await breakMoves(anna, 'silence');
  await anna.getByRole('button', { name: /^Bene banco/ }).click();
  await expect(burn(anna)).toBeDisabled();
  await burn(anna).evaluate(key => key.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: false, pointerId: 2 })));
  await expect.poll(() => anna.evaluate(() => (window as unknown as { tried: string[] }).tried)).toEqual(['bet']);
});

test('a covered 4 on the central phone can be burned from the keyboard', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { burnFours: true });
  const { host } = await marcoAndAnna(context, ['coppe-4', 'spade-7', 'bastoni-6'], 'Anna');
  await host.getByRole('button', { name: 'Dai tu le carte' }).click();
  await expect(own(host)).toHaveAccessibleName(/B per bruciarlo/); // with any card: it tells nothing
  await host.waitForTimeout(400); // the keys rest after a move
  await own(host).focus();
  await host.keyboard.press('b');
  await expect(host.getByText('37 carte nel mazzo')).toBeVisible();
  await host.waitForTimeout(400);
  await expect(own(host)).toHaveAccessibleName(/B per bruciarlo/);
  await host.keyboard.press('b'); // a 6: nothing
  await expect(host.getByText('37 carte nel mazzo')).toBeVisible();
});

test('seven and a half made by burning: no card already on show turns over', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { burnFours: true });
  const { host, other: anna } = await marcoAndAnna(context, ['coppe-4', 'spade-5', 'bastoni-8', 'coppe-7']);
  await host.getByRole('button', { name: 'Dai le carte ad Anna' }).click();
  await ante(anna).click();
  await anna.getByRole('button', { name: /^Carta punti/ }).click();
  await expect(panel(host, 'Anna').getByRole('img', { name: 'Fante di bastoni' })).toBeVisible();
  await more(anna).click();
  await expect(panel(host, 'Anna').getByRole('img', { name: 'Sette di coppe' })).toBeVisible();
  await expect(panel(host, 'Anna').locator('.card-turned')).toHaveCount(0);
  await expect(panel(host, 'Marco').locator('.card-turned')).toHaveCount(1); // the matta's was covered
});

test('a lost «Banco senza pagare» leaves the proposed bet where it was, on both phones', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { freeBank: true });
  const host = await context.newPage();
  const viewer = await watchAs(context, await startShared(host), 'Giocatore 2');
  await setBet(viewer, '0,40');
  await viewer.getByRole('button', { name: 'Punta 0,40 €' }).click();
  await expect(viewer.getByTestId('proposal-outcome')).toContainText('ha ricevuto');
  await expect(host.getByRole('button', { name: 'Modifica' })).toBeVisible();
  await host.getByRole('button', { name: 'Banco senza pagare' }).click();
  const dialog = host.getByRole('dialog', { name: 'Banco senza pagare' });
  await dialog.getByRole('button', { name: 'Anna', exact: true }).click();
  await dialog.getByRole('button', { name: /Anna non paga/ }).click();
  await expect(viewer.getByText('Anna chiama il banco senza pagare e perde')).toBeVisible();
  await expect(viewer.getByTestId('proposal-outcome')).toContainText('ha ricevuto');
  await expect(host.getByRole('button', { name: 'Modifica' })).toBeVisible();
  await host.getByTestId('seat').filter({ hasText: 'Bruno' }).click(); // another challenger does not take that bet
  await expect(host.getByTestId('bet-amount')).toHaveText('0,00 €');
});

test('with «Banco senza pagare» the table keeps its size when the giri are over', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await houseRules(page, { freeBank: true, giriPerDealer: 1 });
  await startGame(page, { players: ['Anna'] });
  const height = async () => (await page.locator('.play-table').boundingBox())!.height;
  const before = await height();
  for (let i = 0; i < 2; i++) {
    await ante(page).click();
    await page.getByTestId('dealer-wins').click();
  }
  await expect(page.getByText('1° giro finito')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Banco senza pagare' })).toBeVisible();
  expect(await height()).toBe(before);
});

test('without the rule nobody burns anything', async ({ browser }) => {
  const context = await newContext(browser);
  const { host, other: anna } = await marcoAndAnna(context, ['coppe-4', 'spade-4']);
  await host.getByRole('button', { name: 'Dai le carte ad Anna' }).click();
  await expect(anna.getByRole('img', { name: 'Quattro di coppe' })).toBeVisible();
  await ante(anna).click();
  await expect(burn(anna)).toHaveCount(0);
  await anna.getByRole('button', { name: /^Sto punti/ }).click();
  await expect(stay(host)).toBeEnabled();
  await expect(burn(host)).toHaveCount(0);
});

test('once the redda is out the deck is mixed again, and everybody is told', async ({ browser }) => {
  const context = await newContext(browser);
  const { host, other: anna } = await marcoAndAnna(context, ['denari-10', 'spade-5', 'coppe-3']);
  await host.getByRole('button', { name: 'Dai le carte ad Anna' }).click();
  await expect(anna.getByRole('img', { name: 'Re di denari, redda' })).toBeVisible();
  await ante(anna).click();
  await anna.getByRole('button', { name: /^Sto punti/ }).click();
  await expect(host.getByText('È uscita la redda')).toHaveCount(0); // still covered
  await stay(host).click();
  await expect(status(host)).toHaveText('Vince Anna: +0,20 €');
  for (const page of [host, anna]) await expect(page.getByText('È uscita la redda: si rimescola')).toBeVisible();
  await host.getByRole('button', { name: 'Annulla', exact: false }).first().click(); // the money, not the cards
  await host.getByRole('button', { name: 'Dai le carte ad Anna' }).click();
  await expect(host.getByText('38 carte nel mazzo')).toBeVisible();
});

test('«Banco senza pagare»: lost it costs nothing, won it empties the pot', async ({ page }) => {
  await houseRules(page, { freeBank: true });
  await startGame(page, { players: ['Anna', 'Bruno'] });
  const pot = page.getByTestId('pot-total');
  const open = () => page.getByRole('button', { name: 'Banco senza pagare' }).click();
  const dialog = page.getByRole('dialog', { name: 'Banco senza pagare' });
  await open();
  await expect(dialog.getByRole('group').getByRole('button')).toHaveText(['Giocatore 2', 'Anna', 'Bruno']); // not the matta
  await expect(dialog.getByRole('button', { name: /^Vince/ }).first()).toBeDisabled();
  await dialog.getByRole('button', { name: 'Anna', exact: true }).click();
  await dialog.getByRole('button', { name: 'Vince Giocatore 1 Anna non paga' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Rimescolate e mostrate l'ultima carta")).toBeVisible();
  await expect(pot).toHaveText('0,80 €');

  // The giro goes on from where it was, and who has called still has their turn
  await page.getByTestId('seat').filter({ hasText: 'Anna' }).click();
  await ante(page).click();
  await challengerWins(page).click();
  await expect(pot).toHaveText('0,60 €');
  await expect(page.getByTestId('seat').filter({ hasText: 'Anna' })).toBeDisabled();

  await open(); // also who has played
  await dialog.getByRole('button', { name: 'Anna', exact: true }).click();
  await dialog.getByRole('button', { name: 'Vince Anna prende 0,60 €' }).click();
  await expect(pot).toHaveText('0,00 €');
  await expect(page.getByRole('heading', { name: 'Giocatore 2 è la matta' })).toBeVisible();
  await fromMenu(page, 'Storico delle mani');
  const history = page.getByRole('dialog', { name: 'Storico delle mani' });
  await expect(history).toContainText('Anna vince il banco senza pagare');
  await expect(history).toContainText('Anna chiama il banco senza pagare e perde');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: "Annulla l'ultima mossa" }).click();
  await expect(pot).toHaveText('0,60 €');
});

test('each rule is offered where it belongs, and is remembered', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 }); // the rules are open beside the players
  await openSetup(page);
  const fours = page.getByRole('switch', { name: 'I 4 si possono bruciare' });
  const free = page.getByRole('switch', { name: 'Banco senza pagare' });
  await expect(fours).toHaveCount(0);
  await expect(free).not.toBeChecked();
  await free.click();
  await page.getByRole('radio', { name: 'Gioco da solo' }).click();
  await expect(free).toHaveCount(0);
  await expect(fours).not.toBeChecked();
  await fours.click();
  await nameFields(page).first().fill('Anna');
  await page.getByRole('button', { name: 'Inizia partita' }).click();
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await expect(menu).toContainText('I 4 si possono bruciare');
  await expect(menu).not.toContainText('senza pagare');
  await page.reload();
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByRole('button', { name: 'Sì, nuova partita' }).click();
  await expect(fours).toBeChecked();
  await page.getByRole('radio', { name: 'Ho un mazzo di carte' }).click();
  await expect(free).toBeChecked();
});
