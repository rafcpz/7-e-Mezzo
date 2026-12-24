// The end of the game: everybody has had their giri at the bank. The table says it, and so does every phone;
// and who has the bank hears that it is up to them. Local channel: each page is one phone.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { balance, fromMenu, newContext, openSetup, stackDeck, startGame, startShared, startWithCards, watchAs } from './helpers';

const antes = (page: Page) => page.getByRole('button', { name: /Raccogli le imposte/ });
const closeBank = (page: Page) => page.getByRole('button', { name: /Chiudi banco e passa il mazzo/ });
const over = (page: Page) => page.getByRole('dialog', { name: 'Partita finita' });
const summary = (phone: Page, title = 'Partita finita') => phone.getByRole('region', { name: title });

/** Two at the table, the second at the bank after this: one more bank and the game is over. */
async function oneBankLeft(page: Page) {
  await startGame(page);
  await closeBank(page).click();
  await antes(page).click();
}

const countChime = (context: BrowserContext) =>
  context.addInitScript(() => {
    const w = window as unknown as { chimes: number };
    w.chimes = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      if (this.type === 'triangle' && Math.abs(this.frequency.value - 880) < 0.1) w.chimes++;
      start.call(this, when);
    };
  });
const chimes = (page: Page) => page.evaluate(() => (window as unknown as { chimes: number }).chimes);

test('when everybody has had the bank the table says it, once, and one can go on', async ({ page }) => {
  await oneBankLeft(page);
  await expect(over(page)).toHaveCount(0);
  await closeBank(page).click();
  await expect(over(page)).toBeVisible();
  await expect(over(page)).toContainText('Giocatore 1');
  await expect(over(page)).not.toContainText('in banca');
  await over(page).getByRole('button', { name: 'Continua a giocare' }).click();
  await expect(over(page)).toHaveCount(0);

  // «Annulla» takes the end back too: the same bank, closed again, says it again
  await page.getByRole('button', { name: "Annulla l'ultima mossa" }).click();
  await closeBank(page).click();
  await antes(page).click(); // who is quicker is told at once, and pays nothing
  await expect(over(page)).toBeVisible();
  await over(page).getByRole('button', { name: 'Continua a giocare' }).click();
  await antes(page).click();
  await closeBank(page).click();
  await expect(antes(page)).toBeVisible();
  await page.waitForTimeout(3000);
  await expect(over(page)).toHaveCount(0);
});

test('the evening is closed from there', async ({ page }) => {
  await oneBankLeft(page);
  await closeBank(page).click();
  await over(page).getByRole('button', { name: 'Chiudi la serata' }).click();
  await expect(page.getByRole('heading', { name: 'Chi gioca' })).toBeVisible();
});

test('the rules ask when the game ends', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openSetup(page);
  const end = page.getByRole('group', { name: 'La partita finisce quando' });
  await expect(end.getByRole('button', { name: 'tutti hanno tenuto il banco' })).toHaveAttribute('aria-pressed', 'true');
  await expect(end).toContainText('Chi viene sbancato ha finito il suo turno.');
  await end.getByRole('button', { name: 'tutti hanno fatto almeno 3 giri' }).click();
  await expect(end).toContainText('Chi viene sbancato riprende il banco più avanti, finché non li ha fatti.');
  await page.getByRole('button', { name: 'Senza limite' }).click();
  await expect(end).toHaveCount(0);
  await expect(page.getByText('La partita finisce quando volete voi.')).toBeVisible();
  await page.getByRole('button', { name: '3', exact: true }).click();
  await page.getByRole('button', { name: 'Inizia Partita' }).click();

  // With the giri to make up for, two banks closed at once are not the end
  for (let i = 0; i < 2; i++) {
    await antes(page).click();
    await closeBank(page).click();
  }
  await fromMenu(page, 'Classifica');
  await expect(page.getByRole('dialog', { name: 'Classifica' })).toContainText('0 di 3');
  await page.waitForTimeout(3000);
  await page.keyboard.press('Escape');
  await expect(over(page)).toHaveCount(0);
});

test('every phone gets the numbers of the evening, and keeps them when the table closes it', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host, ['Anna']);
  const anna = await watchAs(context, link, 'Anna');
  await closeBank(host).click();
  await antes(host).click();
  await closeBank(host).click();
  await antes(host).click();
  await expect(summary(anna)).toHaveCount(0);
  await closeBank(host).click();

  await expect(summary(anna)).toBeVisible();
  await expect(summary(anna)).toContainText('Vincita più grande');
  await expect(summary(anna)).toContainText('Giri da mazziere');
  await over(host).getByRole('button', { name: 'Continua a giocare' }).click();
  await antes(host).click();
  await expect(summary(anna)).toHaveCount(0);

  await fromMenu(host, 'Chiudi la serata');
  await host.getByRole('dialog', { name: 'Riepilogo della serata' }).getByRole('button', { name: 'Chiudi la serata' }).click();
  await expect(anna.getByText('La partita non esiste o è finita.')).toBeVisible();
  await expect(summary(anna, 'Riepilogo della serata')).toContainText('Giocatore 1');
  await expect(balance(anna)).toBeVisible();
  await context.close();
});

test('the bank rings on the phone of who gets it, with a real deck', async ({ browser }) => {
  const context = await newContext(browser);
  await countChime(context);
  const host = await context.newPage();
  const link = await startShared(host, ['Anna']); // the bank goes to Giocatore 2, then to Anna
  const anna = await watchAs(context, link, 'Anna');
  await closeBank(host).click();
  await antes(host).click();
  await expect(anna.getByText('mazziere Giocatore 2')).toBeVisible();
  expect(await chimes(anna)).toBe(0);
  await closeBank(host).click();
  await expect.poll(() => chimes(anna)).toBe(1);
  await expect(anna.getByText('Tieni tu il banco')).toBeVisible();
  await context.close();
});

test('with the cards of the app it rings for the first hand to deal, and after a challenger gone over', async ({ browser }) => {
  const context = await newContext(browser);
  await countChime(context);
  const host = await context.newPage();
  // Bruno: 7, then 5 and over. Marco has the bank, on his own phone
  await stackDeck(host, ['coppe-7', 'spade-5', 'bastoni-5']);
  const link = await startWithCards(host, ['Marco', 'Bruno', 'Carla']);
  const marco = await watchAs(context, link, 'Marco');
  const bruno = await watchAs(context, link, 'Bruno');
  const deal = marco.getByRole('button', { name: 'Dai le carte a Bruno' });
  await expect(deal).toBeEnabled();
  await expect.poll(() => chimes(marco)).toBe(1);
  await deal.click();
  await expect(bruno.getByRole('heading', { name: /Tocca a te/ })).toBeVisible();
  await bruno.getByRole('button', { name: /^Imposta/ }).click();
  await bruno.getByRole('button', { name: /^Carta(?! e banco)/ }).click();
  await expect(marco.getByRole('button', { name: 'Dai le carte a Carla' })).toBeVisible();
  await expect.poll(() => chimes(marco)).toBe(2);
  await context.close();
});
