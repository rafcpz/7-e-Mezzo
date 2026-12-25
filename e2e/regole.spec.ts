// The house rules: the 4s that can be burned and the redda, with the app's cards; «Banco senza pagare», with
// a real deck. Local channel: each page is one phone.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { challengerWins, fromMenu, nameFields, newContext, openSetup, stackDeck, startGame, startWithCards, watchAs } from './helpers';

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
const askBurn = (page: Page) => page.getByRole('button', { name: 'Hai un 4? Brucialo' });
const ante = (page: Page) => page.getByRole('button', { name: /^Imposta/ });
const stay = (page: Page) => page.getByRole('button', { name: 'Sto', exact: true });

async function iAm(page: Page, name: string) {
  await fromMenu(page, /^Io sono/);
  await page.getByRole('dialog', { name: 'Chi sei?' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
}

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

test('the central phone never tells who looks at it that the covered card is a 4', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { burnFours: true });
  const { host, other: marco } = await marcoAndAnna(context, ['coppe-5', 'spade-7', 'bastoni-1', 'coppe-2'], 'Anna');
  await host.getByRole('button', { name: 'Dai tu le carte' }).click();
  // The key is there with any card
  await askBurn(host).click();
  await expect(host.getByText('Non è un 4: non si brucia')).toBeVisible();
  await expect(host.getByText('36 carte nel mazzo')).toHaveCount(0);
  await expect(host.getByText('38 carte nel mazzo')).toBeVisible();
  await expect(marco.getByText(/bruciato/)).toHaveCount(0);
});

test('the central phone burns the 4 of its own player', async ({ browser }) => {
  const context = await newContext(browser);
  await houseRules(context, { burnFours: true });
  const { host, other: marco } = await marcoAndAnna(context, ['coppe-4', 'spade-7', 'bastoni-1'], 'Anna');
  await host.getByRole('button', { name: 'Dai tu le carte' }).click();
  await askBurn(host).click();
  await expect(host.getByText('37 carte nel mazzo')).toBeVisible();
  await expect(marco.getByText('Anna ha bruciato un 4')).toBeVisible();
  expect(await marco.content()).not.toContain('Asso di bastoni');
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
  await expect(askBurn(page)).toHaveCount(0);
  await burn(page).click();
  await expect(page.getByRole('img', { name: 'Sei di bastoni' })).toBeVisible();
  await expect(burn(page)).toHaveCount(0);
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
