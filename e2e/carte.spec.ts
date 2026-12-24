// Playing with the app's own cards: the central phone deals and shows the table, each player holds
// their covered card on their own phone. Local channel: each page is one phone.
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { allowBanco, APP, closeSharePanel, dealerWins, fromMenu, menuItem, newContext, openSetup, openSharePanel, roomIdOf, setupWithCards, stackDeck, startWithCards, watchAs } from './helpers';

const CHANNEL = '7-e-mezzo:canale-locale:';
const seat = (page: Page, name: string) => page.getByTestId('seat').and(page.getByRole('button', { name, exact: true }));
const panel = (page: Page, name: string) => page.getByRole('group', { name: `Carte di ${name}` });
const dealTo = (page: Page, who: string) => page.getByRole('button', { name: `Dai le carte ${who}` });
const status = (page: Page) => page.getByTestId('card-status');
const closeBank = (page: Page) => page.getByRole('button', { name: /Chiudi banco e passa il mazzo/ });
const undo = (page: Page) => page.getByRole('button', { name: "Annulla l'ultima mossa" });
const hostPot = (page: Page) => page.getByTestId('pot-total');
const callOff = (page: Page) => page.getByRole('button', { name: 'Annulla questa mano' });
/** The cards in a panel, which also holds the figure of what they are worth. */
const cardsIn = (where: Locator) => where.getByRole('img', { name: / di |^Carta coperta/ });
const worth = (where: Locator, points: string) => where.getByRole('img', { name: points, exact: true });
const cover = (page: Page) => page.getByRole('button', { name: /^La tua carta coperta/ });

async function iAm(page: Page, name: string) {
  await fromMenu(page, /^Io sono/);
  const picker = page.getByRole('dialog', { name: 'Chi sei?' });
  await picker.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(picker).toBeHidden();
}

/** Marco, who deals, is the central phone; Anna has hers. The antes are in: 0,60 in the pot. */
async function marcoDeals(context: BrowserContext, deck: string[]) {
  const host = await context.newPage();
  await stackDeck(host, deck);
  const link = await startWithCards(host);
  await iAm(host, 'Marco');
  const anna = await watchAs(context, link, 'Anna');
  await expect(dealTo(host, 'ad Anna')).toBeEnabled();
  return { host, anna, link };
}

/** What a phone would send, for the player it holds, once it has the table as it is on the central phone.
    The step is read there: each page sees the others' localStorage a little late, the saved game included. */
async function send(host: Page, page: Page, link: string, move: Record<string, unknown>) {
  const step = await host.evaluate(() => JSON.parse(localStorage.getItem('7-e-mezzo:partita')!).cards.step as number);
  await page.waitForFunction(([key, step]) => {
    const { table } = JSON.parse(JSON.parse(localStorage.getItem(key)!).json) as { table: { step: number } };
    return table.step === step;
  }, [CHANNEL + roomIdOf(link), step] as const);
  await page.evaluate(([prefix, room, sent]) => {
    const table = (JSON.parse(JSON.parse(localStorage.getItem(prefix + room)!).json) as { table: { step: number } }).table;
    const me = localStorage.getItem(`7-e-mezzo:chi-sei:${room}`);
    const tab = sessionStorage.getItem(`${prefix}scheda`);
    localStorage.setItem(`${prefix}mosse:${room}:${tab}`, JSON.stringify({ playerId: me, step: table.step, at: Date.now(), ...(sent as object) }));
  }, [CHANNEL, roomIdOf(link), move] as const);
}

test.describe('setup', () => {
  test('the deck is the first choice, and is proposed again next time', async ({ browser }) => {
    const context = await newContext(browser);
    const host = await context.newPage();
    await openSetup(host);
    const real = host.getByRole('radio', { name: 'Ho un mazzo di carte' });
    const app = host.getByRole('radio', { name: 'Uso le carte in app' });
    await expect(real).toHaveAttribute('aria-checked', 'true');
    await app.click();
    await expect(host.getByText('Ognuno vede le sue carte sul proprio telefono.')).toBeVisible();
    await expect(real).toHaveAttribute('aria-checked', 'false');
    await host.getByRole('button', { name: 'Inizia Partita' }).click();
    await host.getByRole('dialog', { name: 'Condividi partita' }).getByRole('button', { name: 'Chiudi' }).click();
    await host.reload();
    await expect(host.getByText("Con le carte dell'app")).toBeVisible(); // the game to resume says so
    await host.getByRole('button', { name: 'Nuova partita' }).click();
    await host.getByRole('button', { name: 'Sì, nuova partita' }).click();
    await expect(app).toHaveAttribute('aria-checked', 'true');
    // The arrows move the choice, as in any group of radios
    await app.press('ArrowLeft');
    await expect(real).toHaveAttribute('aria-checked', 'true');
    await expect(real).toBeFocused();
  });

  test('sharing comes first: without consent no cards are dealt', async ({ browser }) => {
    const context = await newContext(browser);
    const host = await context.newPage();
    await setupWithCards(host);
    const dialog = host.getByRole('dialog', { name: 'Condividi partita' });
    await expect(dialog).toContainText('Anche le carte passano da Google Firebase.');
    await expect(dialog).not.toContainText('proporre puntate');
    await dialog.getByRole('button', { name: 'Non ora' }).click();
    await host.getByRole('button', { name: /Raccogli le imposte/ }).click();
    await expect(host.getByRole('button', { name: /^Dai le carte/ })).toHaveCount(0);
    await host.getByRole('button', { name: 'Condividi la partita' }).click();
    await expect(dialog).toBeVisible();
  });
});

test('the table shows the hand, not the keypad, and waits for the phones', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await stackDeck(host, ['coppe-2', 'spade-5', 'bastoni-10', 'spade-2']);
  const link = await startWithCards(host);
  await expect(host.getByText('Aspettiamo Marco e Anna')).toBeVisible();
  await expect(dealTo(host, 'ad Anna')).toBeDisabled();
  await expect(host.getByRole('button', { name: /^(Aggiungi|Vince)/ })).toHaveCount(0);
  await iAm(host, 'Marco');
  await expect(host.getByText('Aspettiamo Anna', { exact: true })).toBeVisible();

  // The seats choose who is next, until the cards are out
  await seat(host, 'Bruno').click();
  await expect(dealTo(host, 'a Bruno')).toBeDisabled();
  await seat(host, 'Anna').click();
  const anna = await watchAs(context, link, 'Anna');
  await dealTo(host, 'ad Anna').click();
  await expect(status(host)).toHaveText('Anna sta decidendo');
  await expect(seat(host, 'Bruno')).toBeDisabled();
  await expect(undo(host)).toHaveCount(0);
  await expect(callOff(host)).toBeEnabled();
  await expect(closeBank(host)).toHaveCount(0);
  await expect(host.getByText('38 carte nel mazzo')).toBeVisible();
  await expect(cardsIn(panel(host, 'Anna'))).toHaveCount(1);

  await send(host, anna, link, { kind: 'bet', amountCents: 40 });
  await expect(host.getByText('Anna ha puntato 0,40 €')).toBeVisible();
  await send(host, anna, link, { kind: 'card' });
  await expect(panel(host, 'Anna').getByRole('img', { name: 'Re di bastoni' })).toBeVisible();
  await expect(panel(host, 'Anna').getByRole('img', { name: 'Carta coperta' })).toHaveCount(1);
  expect(await host.content()).not.toContain('Due di coppe');
});

test('the covered card of the central phone is seen only while it is pressed', async ({ browser }) => {
  const context = await newContext(browser);
  const { host } = await marcoDeals(context, ['coppe-2', 'spade-5']);
  await dealTo(host, 'ad Anna').click();
  const hidden = async () => {
    await expect(panel(host, 'Marco').getByRole('img', { name: 'Carta coperta' })).toHaveCount(1);
    const html = await host.content();
    expect(html).not.toMatch(/Cinque di spade|spade-5/);
  };
  const shown = async () => {
    await expect(panel(host, 'Marco').getByRole('img', { name: 'Cinque di spade' })).toBeVisible();
    await expect(worth(panel(host, 'Marco'), '5 punti')).toBeVisible();
  };
  await hidden();
  const box = (await cover(host).boundingBox())!;
  await host.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await host.mouse.down();
  await shown();
  await host.mouse.up();
  await hidden();
  await cover(host).focus();
  for (const key of [' ', 'Enter']) {
    await host.keyboard.down(key);
    await shown();
    await host.keyboard.up(key);
    await hidden();
  }
  await host.keyboard.down(' ');
  await shown();
  await host.evaluate(() => (document.activeElement as HTMLElement).blur());
  await hidden();
  await host.keyboard.up(' ');
});

test('the central phone plays the hand of its own player, and the money moves by itself', async ({ browser }) => {
  const context = await newContext(browser);
  const { host, anna, link } = await marcoDeals(context, ['coppe-6', 'spade-5', 'denari-5']);
  await dealTo(host, 'ad Anna').click();
  await send(host, anna, link, { kind: 'bet', amountCents: 40 });
  await expect(host.getByText('Anna ha puntato 0,40 €')).toBeVisible();
  await send(host, anna, link, { kind: 'stand' });
  await expect(status(host)).toHaveText('Tocca a te!');
  await expect(panel(host, 'Marco').getByRole('img', { name: 'Cinque di spade' })).toBeVisible();
  await host.getByRole('button', { name: 'Carta', exact: true }).click();
  await expect(status(host)).toHaveText('Vince Anna: +0,40 €');
  await expect(worth(panel(host, 'Marco'), '10 punti, sballato')).toBeVisible();
  await expect(panel(host, 'Anna').getByRole('img', { name: 'Sei di coppe' })).toBeVisible();
  await expect(hostPot(host)).toHaveText('0,20 €');
  await expect(dealTo(host, 'a Bruno')).toBeVisible();

  // Undo takes back the money, never the cards
  await undo(host).click();
  // What was undone is said below the cards, whole, for a few seconds
  const undone = host.getByRole('status').filter({ hasText: 'Annullato:' });
  await expect(undone).toBeInViewport({ ratio: 1 });
  expect(await undone.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  if (process.env.SHOT) await host.screenshot({ path: process.env.SHOT });
  await expect(hostPot(host)).toHaveText('0,60 €');
  await expect(dealTo(host, 'ad Anna')).toBeEnabled();
  await expect(cardsIn(panel(host, 'Anna'))).toHaveCount(0);
  await expect(host.getByText('37 carte nel mazzo')).toBeVisible({ timeout: 8000 });
});

test('the challenger can be the central phone', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await stackDeck(host, ['denari-7', 'spade-5', 'coppe-9', 'spade-2']);
  const link = await startWithCards(host);
  await iAm(host, 'Anna');
  await watchAs(context, link, 'Marco');
  await host.getByRole('button', { name: 'Dai tu le carte' }).click(); // the bank is on Marco's phone
  await expect(host.getByRole('heading', { name: /Quanto punti\?$/ })).toBeVisible();
  // The bet is made looking at the own card, which is covered here too
  await expect(cover(host)).toBeVisible();
  await expect(host.getByRole('button', { name: 'Carta almeno 0,20 €' })).toBeDisabled();
  await expect(host.getByRole('button', { name: 'Bene banco dal 2° giro' })).toBeDisabled();
  await host.getByRole('button', { name: /^Imposta/ }).click();
  await host.getByRole('button', { name: 'Carta punti 0,20 €' }).click();
  // Seven and a half: it stops by itself and is shown at once
  await expect(panel(host, 'Anna').getByRole('img', { name: 'Sette di denari, matta' })).toBeVisible();
  await expect(worth(panel(host, 'Anna'), '7 punti e mezzo')).toBeVisible();
  await expect(status(host)).toHaveText('Marco sta decidendo');
});

test('a hand is called off only after a confirmation, and no money moves', async ({ browser }) => {
  const context = await newContext(browser);
  const { host, anna, link } = await marcoDeals(context, ['coppe-2', 'spade-5']);
  await dealTo(host, 'ad Anna').click();
  await send(host, anna, link, { kind: 'bet', amountCents: 40 });
  await host.getByRole('button', { name: 'Annulla questa mano' }).click();
  const dialog = host.getByRole('dialog', { name: 'Annullare questa mano?' });
  await dialog.getByRole('button', { name: 'No, si continua' }).click();
  await expect(dialog).toBeHidden();
  await expect(cardsIn(panel(host, 'Anna'))).toHaveCount(1);
  await host.getByRole('button', { name: 'Annulla questa mano' }).click();
  await dialog.getByRole('button', { name: 'Sì, annulla la mano' }).click();
  await expect(status(host)).toHaveText('Mano annullata');
  await expect(hostPot(host)).toHaveText('0,60 €');
  await expect(dealTo(host, 'ad Anna')).toBeEnabled();
});

test('a player whose phone is gone can be skipped, before the cards are out', async ({ browser }) => {
  const context = await newContext(browser);
  const { host, anna, link } = await marcoDeals(context, []);
  const skip = host.getByRole('button', { name: 'Salta Anna per questo giro' });
  await expect(skip).toHaveCount(0);
  await anna.close({ runBeforeUnload: false });
  await expect(host.getByText('Aspettiamo Anna', { exact: true })).toBeVisible();
  await skip.click();
  await expect(dealTo(host, 'a Bruno')).toBeVisible();
  await expect(hostPot(host)).toHaveText('0,60 €');
  await undo(host).click();
  await expect(skip).toBeVisible();

  // Gone in the middle of a hand: it waits, and says so
  await watchAs(context, link, 'Anna').then(async back => {
    await dealTo(host, 'ad Anna').click();
    await expect(status(host)).toHaveText('Anna sta decidendo');
    await back.close();
  });
  await expect(status(host)).toHaveText('Il telefono di Anna non è collegato');
  await expect(skip).toHaveCount(0);
});

test('past the giri it only advises to close the bank', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await openSetup(host);
  await host.getByRole('radio', { name: 'Uso le carte in app' }).click();
  await host.getByRole('button', { name: '1', exact: true }).click();
  await host.getByRole('button', { name: 'Inizia Partita' }).click();
  await host.getByRole('button', { name: 'Condividi', exact: true }).click();
  const link = await host.getByRole('textbox', { name: 'Link alla partita' }).inputValue();
  await closeSharePanel(host);
  await host.getByRole('button', { name: /Raccogli le imposte/ }).click();
  await iAm(host, 'Giocatore 1');
  await expect(closeBank(host)).not.toContainText('giro finito');
  await host.getByRole('button', { name: 'Salta Giocatore 2 per questo giro' }).click();
  await expect(closeBank(host)).toContainText('1° giro finito');
  const other = await watchAs(context, link, 'Giocatore 2');
  await expect(dealTo(host, 'a Giocatore 2')).toBeEnabled();
  await closeBank(host).click();
  await expect(other.getByText('i raccolgono le imposte dal telefono al centro.')).toBeVisible();
  await expect(host.getByRole('button', { name: /Raccogli le imposte/ })).toBeVisible();
  await expect(host.getByRole('button', { name: 'Chi entra, chi esce?' })).toBeVisible();
});

test('a reload in the middle of a hand finds the same cards; without sharing the hand waits', async ({ browser }) => {
  const context = await newContext(browser);
  const { host, anna, link } = await marcoDeals(context, ['coppe-2', 'spade-5', 'bastoni-10']);
  await dealTo(host, 'ad Anna').click();
  await send(host, anna, link, { kind: 'bet', amountCents: 40 });
  await expect(host.getByText('Anna ha puntato 0,40 €')).toBeVisible();
  await host.reload();
  await host.getByRole('button', { name: 'Riprendi' }).click();
  await expect(host.getByText('Anna ha puntato 0,40 €')).toBeVisible();
  await expect(host.getByText('38 carte nel mazzo')).toBeVisible();
  await send(host, anna, link, { kind: 'card' });
  await expect(panel(host, 'Anna').getByRole('img', { name: 'Re di bastoni' })).toBeVisible();

  await openSharePanel(host);
  await host.getByRole('button', { name: 'Smetti di condividere' }).click();
  await closeSharePanel(host);
  await expect(host.getByRole('button', { name: 'Condividi la partita' })).toBeVisible();
  await expect(host.getByText('Anna ha puntato 0,40 €')).toBeVisible();
});

test('each phone chooses its deck, in the middle of a hand too, and keeps it', async ({ browser }) => {
  // Two contexts could not share the local channel, so the two pages share the saved choice: each one
  // keeps on screen the deck it was showing until it is reloaded
  const context = await newContext(browser);
  const { host, anna } = await marcoDeals(context, ['coppe-5', 'spade-6']);
  await dealTo(host, 'ad Anna').click();
  const mine = anna.getByRole('img', { name: 'Cinque di coppe' });
  await expect(mine).toBeVisible();
  const [neapolitan, neapolitanCover] = [await mine.innerHTML(), await cover(host).innerHTML()];

  await anna.getByRole('button', { name: 'Mazzo', exact: true }).click();
  const picker = anna.getByRole('dialog', { name: 'Mazzo' });
  await expect(picker.getByRole('button', { name: 'Napoletane' })).toHaveAttribute('aria-pressed', 'true');
  await picker.getByRole('button', { name: 'Siciliane' }).click();
  await expect(picker).toBeHidden();
  await expect.poll(() => mine.innerHTML()).not.toBe(neapolitan);
  expect(await cover(host).innerHTML()).toBe(neapolitanCover); // the other phone is as it was
  const sicilian = await mine.innerHTML();
  await anna.reload();
  await expect(mine).toBeVisible();
  expect(await mine.innerHTML()).toBe(sicilian);

  await fromMenu(host, /^Mazzo/);
  await host.getByRole('dialog', { name: 'Mazzo' }).getByRole('button', { name: 'Trevisane' }).click();
  await expect.poll(() => cover(host).innerHTML()).not.toBe(neapolitanCover);
  await host.getByRole('button', { name: 'Menu' }).click();
  await expect(menuItem(host, 'Mazzo Trevisane')).toBeVisible();
  expect(await mine.innerHTML()).toBe(sicilian);
  expect(await host.evaluate(() => JSON.parse(localStorage.getItem('7-e-mezzo:impostazioni')!).cardSkin)).toBe('trevisane');
});

test('with a real deck nothing of the cards is there', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const asked: string[] = [];
  host.on('request', r => asked.push(new URL(r.url()).pathname));
  await openSetup(host);
  await host.getByRole('button', { name: 'Inizia Partita' }).click();
  await host.getByRole('button', { name: /Raccogli le imposte/ }).click();
  await expect(dealerWins(host)).toBeVisible();
  await expect(host.getByRole('dialog')).toHaveCount(0);
  expect(asked.some(p => /CardTable|DeckPicker|PlayingCard|carte\/art|cardDesk/.test(p))).toBe(false);
  expect(await host.evaluate(() => 'cards' in JSON.parse(localStorage.getItem('7-e-mezzo:partita')!))).toBe(false);
  expect(asked).toContain(APP);
});

/** Everyone on their own phone, the central one belongs to nobody. Anna's page is opened last: only hers can be reloaded. */
async function threePhones(context: BrowserContext, deck: string[]) {
  const host = await context.newPage();
  await stackDeck(host, deck);
  const link = await startWithCards(host);
  const marco = await watchAs(context, link, 'Marco');
  const bruno = await watchAs(context, link, 'Bruno');
  const anna = await watchAs(context, link, 'Anna');
  for (const page of [marco, bruno, anna]) await page.setViewportSize({ width: 375, height: 667 });
  await expect(dealTo(marco, 'ad Anna')).toBeEnabled();
  return { host, link, marco, bruno, anna };
}
const mine = (page: Page) => page.getByRole('group', { name: 'Le tue carte' });
const said = (page: Page) => page.getByTestId('card-status');
const balance = (page: Page) => page.getByTestId('my-balance');
const card = (page: Page) => page.getByRole('button', { name: 'Carta', exact: true });
const stay = (page: Page) => page.getByRole('button', { name: 'Sto', exact: true });
/** The bet and the first move are one tap. */
async function bet(page: Page, twenties: number, then: 'Carta' | 'Sto') {
  for (let i = 0; i < twenties; i++) await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await page.getByRole('button', { name: `${then} punti 0,${twenties * 2}0 €` }).click();
}

test('while the bank is on another phone, the central one waits for it and deals only as a second choice', async ({ browser }) => {
  const context = await newContext(browser);
  const { host, marco, bruno, anna } = await threePhones(context, ['coppe-6', 'spade-7']);
  await host.setViewportSize({ width: 375, height: 667 });
  const wait = host.getByText('Aspettiamo che Marco dia le carte', { exact: true });
  const instead = host.getByRole('button', { name: 'Dai tu le carte', exact: true });
  await expect(wait).toBeInViewport({ ratio: 1 });
  await expect(host.getByRole('button', { name: /^Dai le carte/ })).toHaveCount(0);
  await expect(instead).toBeEnabled();
  expect((await instead.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(closeBank(host)).toBeInViewport({ ratio: 1 });
  if (process.env.SHOT) await host.screenshot({ path: process.env.SHOT });
  await instead.click();
  await expect(anna.getByRole('img', { name: 'Sei di coppe' })).toBeVisible();
  await expect(wait).toHaveCount(0);
  await bet(anna, 1, 'Sto');
  await expect(said(marco)).toHaveText('Tocca a te!');
  await stay(marco).click();
  await expect(status(host)).toHaveText('Vince il banco: Anna −0,20 €');
  await expect(wait).toBeVisible();

  // Someone else is missing: that is who is waited for
  await bruno.close();
  await expect(host.getByText('Aspettiamo Bruno', { exact: true })).toBeVisible();
  await expect(wait).toHaveCount(0);
  await expect(instead).toBeDisabled();
  // The bank's own phone is gone: no waiting for it to deal
  await marco.close();
  await expect(host.getByText('Aspettiamo Marco e Bruno', { exact: true })).toBeVisible();
  await expect(dealTo(host, 'a Bruno')).toBeDisabled();
});

test.describe("a player's phone", () => {
  test('a hand won, from two phones; the third sees backs only', async ({ browser }) => {
    const context = await newContext(browser);
    const { link, marco, bruno, anna } = await threePhones(context, ['coppe-6', 'spade-5', 'bastoni-10', 'denari-5']);
    await dealTo(marco, 'ad Anna').click();
    await expect(anna.getByRole('img', { name: 'Sei di coppe' })).toBeVisible();
    await expect(mine(marco).getByRole('img', { name: 'Cinque di spade' })).toBeVisible();
    const noLeak = async () => {
      expect(await bruno.content()).not.toMatch(/Sei di coppe|Cinque di spade|coppe-6|spade-5/);
      expect(await marco.content()).not.toMatch(/Sei di coppe|coppe-6/);
      expect(await anna.content()).not.toMatch(/Cinque di spade|spade-5/);
      expect(await bruno.evaluate(k => localStorage.getItem(k), CHANNEL + roomIdOf(link))).not.toMatch(/coppe-6|spade-5|denari-5/);
    };
    await noLeak();
    await expect(said(bruno)).toHaveText('Anna sta decidendo');
    await expect(card(bruno).or(stay(bruno))).toHaveCount(0);
    await bet(anna, 2, 'Carta');
    await expect(anna.getByText('Hai puntato 0,40 €')).toBeVisible();
    await expect(worth(mine(anna), '6 punti e mezzo')).toBeVisible();
    await expect(cardsIn(panel(bruno, 'Anna'))).toHaveCount(2);
    await noLeak();
    await stay(anna).click();
    await expect(panel(anna, 'Marco').getByRole('img', { name: 'Cinque di spade' })).toBeVisible();
    await card(marco).click();
    await expect(said(anna)).toHaveText('Vinci tu: +0,40 €');
    await expect(said(marco)).toHaveText('Vince Anna: +0,40 €');
    await expect(worth(mine(marco), '10 punti, sballato')).toBeVisible();
    await expect(balance(anna)).toHaveText('+0,20 €');
    await expect(anna.getByText('Adesso tocca a Bruno')).toBeVisible();
    await expect(bruno.getByText('Adesso tocca a te')).toBeVisible();
  });

  test('a loss, a bust with both covers shown, then a tie for the bank', async ({ browser }) => {
    const context = await newContext(browser);
    const { marco, bruno, anna } = await threePhones(context, ['coppe-6', 'spade-7', 'coppe-5', 'spade-2', 'denari-6', 'coppe-4', 'spade-4']);
    await dealTo(marco, 'ad Anna').click();
    await bet(anna, 1, 'Sto');
    await stay(marco).click();
    await expect(said(anna)).toHaveText('Vince il banco: −0,20 €');
    await expect(balance(anna)).toHaveText('−0,40 €');

    await dealTo(marco, 'a Bruno').click();
    await bet(bruno, 1, 'Carta');
    await expect(worth(mine(bruno), '11 punti, sballato')).toBeVisible();
    await expect(said(bruno)).toHaveText('Vince il banco: −0,20 €');
    await expect(panel(anna, 'Bruno').getByRole('img', { name: 'Cinque di coppe' })).toBeVisible();
    await expect(panel(anna, 'Marco').getByRole('img', { name: 'Due di spade' })).toBeVisible();

    await dealTo(marco, 'ad Anna').click();
    await bet(anna, 1, 'Sto');
    await stay(marco).click();
    await expect(said(anna)).toHaveText('Vince il banco: −0,20 €');
  });

  test('seven and a half stops by itself, and the bank is broken', async ({ browser }) => {
    const context = await newContext(browser);
    await allowBanco(context);
    const { host, marco, anna } = await threePhones(context, ['coppe-7', 'spade-6', 'spade-9', 'bastoni-7']);
    await dealTo(marco, 'ad Anna').click();
    await bet(anna, 3, 'Carta');
    await expect(worth(mine(anna), '7 punti e mezzo')).toBeVisible();
    await expect(card(anna)).toHaveCount(0);
    await expect(panel(marco, 'Anna').getByRole('img', { name: 'Sette di coppe' })).toBeVisible();
    await card(marco).click();
    await expect(said(anna)).toHaveText('Vinci tu: +0,60 €');
    await expect(marco.getByText(/Il banco passa ad Anna/)).toBeVisible();
    await expect(dealTo(marco, 'ad Anna')).toHaveCount(0);
    await host.getByRole('button', { name: /Raccogli le imposte/ }).click();
    await expect(dealTo(anna, 'a Bruno')).toBeEnabled();
  });

  test('a double tap draws one card', async ({ browser }) => {
    const context = await newContext(browser);
    const { host, marco, anna } = await threePhones(context, ['coppe-1', 'spade-5', 'coppe-2', 'spade-1', 'denari-1']);
    await dealTo(marco, 'ad Anna').click();
    const twiceOn = (b: HTMLElement) => { b.click(); b.click(); };
    await anna.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
    const first = anna.getByRole('button', { name: 'Carta punti 0,20 €' });
    await expect(first).toBeEnabled();
    await first.evaluate(twiceOn);
    await expect(cardsIn(mine(anna))).toHaveCount(2);
    await expect(host.getByText('37 carte nel mazzo')).toBeVisible();
    await expect(card(anna)).toBeEnabled();
    await card(anna).evaluate(twiceOn);
    await expect(cardsIn(mine(anna))).toHaveCount(3);
    await expect(worth(mine(anna), '4 punti')).toBeVisible();
    await expect(host.getByText('36 carte nel mazzo')).toBeVisible();
  });

  test('a phone reloaded, or changed, in the middle of a hand finds its card', async ({ browser }) => {
    const context = await newContext(browser);
    const { link, marco, anna } = await threePhones(context, ['coppe-6', 'spade-5', 'bastoni-10']);
    await dealTo(marco, 'ad Anna').click();
    await bet(anna, 1, 'Carta');
    await expect(card(anna)).toBeEnabled();
    await anna.reload();
    await expect(mine(anna).getByRole('img', { name: 'Sei di coppe' })).toBeVisible();
    await anna.close();
    await expect(said(marco)).toHaveText('Il telefono di Anna non è collegato');
    const other = await watchAs(context, link, 'Anna');
    await expect(mine(other).getByRole('img', { name: 'Sei di coppe' })).toBeVisible();
    await stay(other).click();
    await expect(card(marco)).toBeEnabled();
  });

  test('without the central phone everything waits, and goes on when it is back', async ({ browser }) => {
    const context = await newContext(browser);
    const { host, marco, anna } = await threePhones(context, ['coppe-6', 'spade-5', 'bastoni-10', 'coppe-10']);
    await dealTo(marco, 'ad Anna').click();
    await bet(anna, 1, 'Carta');
    await expect(card(anna)).toBeEnabled();
    await host.goto('about:blank');
    await expect(anna.getByText('Il telefono al centro non è collegato')).toBeVisible();
    await expect(card(anna)).toBeDisabled();
    await expect(stay(anna)).toBeDisabled();
    await host.goto(APP);
    await host.getByRole('button', { name: 'Riprendi' }).click();
    await expect(card(anna)).toBeEnabled();
    await card(anna).click();
    await expect(worth(mine(anna), '7 punti')).toBeVisible();
  });

  test('a small phone shows nine cards and the buttons without scrolling', async ({ browser }) => {
    const context = await newContext(browser, { reducedMotion: 'reduce' }); // measured where they land
    const figures = ['coppe-8', 'spade-5', 'coppe-9', 'coppe-10', 'denari-8', 'denari-9', 'denari-10', 'spade-8', 'spade-9', 'spade-10'];
    const { marco, anna } = await threePhones(context, figures);
    await dealTo(marco, 'ad Anna').click();
    await expect(anna.getByRole('button', { name: 'Bene banco' })).toBeInViewport({ ratio: 1 });
    await bet(anna, 1, 'Carta');
    for (let n = 2; n <= 9; n++) {
      if (n > 2) await card(anna).click();
      await expect(cardsIn(mine(anna))).toHaveCount(n);
    }
    await expect(card(anna)).toBeInViewport({ ratio: 1 });
    await expect(stay(anna)).toBeInViewport({ ratio: 1 });
    const boxes = await mine(anna).locator('.card-slot').evaluateAll(all => all.map(e => e.getBoundingClientRect().toJSON() as DOMRect));
    boxes.forEach((b, i) => {
      expect(b.left).toBeGreaterThanOrEqual(0);
      expect(b.right).toBeLessThanOrEqual(375);
      if (i) expect(b.left - boxes[i - 1].left).toBeGreaterThan(b.width * 0.24); // the corner of the one below
    });
  });

  test('past the giri the phone of who deals says so', async ({ browser }) => {
    const context = await newContext(browser);
    const { host, marco } = await threePhones(context, []);
    await expect(marco.getByText(/giro finito/)).toHaveCount(0);
    await host.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('7-e-mezzo:partita')!);
      saved.state.gameRound = saved.state.rules.giriPerDealer + 1;
      localStorage.setItem('7-e-mezzo:partita', JSON.stringify(saved));
    });
    await host.reload();
    await host.getByRole('button', { name: 'Riprendi' }).click();
    await expect(marco.getByText(/3° giro finito/)).toBeVisible();
    await expect(dealTo(marco, 'ad Anna')).toBeEnabled();
  });
});

test('the page of who watches a game with a real deck asks for no cards', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await openSetup(host);
  await host.getByRole('button', { name: 'Inizia Partita' }).click();
  await openSharePanel(host);
  await host.getByRole('button', { name: 'Condividi', exact: true }).click();
  const link = await host.getByRole('textbox', { name: 'Link alla partita' }).inputValue();
  await closeSharePanel(host);
  const asked: string[] = [];
  context.on('request', r => asked.push(new URL(r.url()).pathname));
  const phone = await watchAs(context, link, 'Giocatore 2');
  await host.getByRole('button', { name: /Raccogli le imposte/ }).click();
  await expect(phone.getByRole('heading', { name: /^Tocca a te!/ })).toBeVisible();
  expect(asked.some(p => /CardPlay|DeckPicker|PlayingCard|carte\/art/.test(p))).toBe(false);
});

test.describe('movement', () => {
  /** The cards' animations started on this page, by name. */
  const watchMoves = (context: BrowserContext) =>
    context.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { moved: string[] }).moved = seen;
      document.addEventListener('animationstart', e => { if (e.animationName.startsWith('card-')) seen.push(e.animationName); }, true);
    });
  const moved = (page: Page) => page.evaluate(() => (window as unknown as { moved: string[] }).moved);

  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`cards ${reducedMotion === 'reduce' ? 'just appear with reduced motion' : 'move, and the buttons never wait for them'}`, async ({ browser }) => {
      const context = await newContext(browser, { reducedMotion });
      await watchMoves(context);
      const { host, marco, anna } = await threePhones(context, ['coppe-1', 'spade-5', 'coppe-2', 'spade-1', 'bastoni-1', 'spade-2']);
      await dealTo(marco, 'ad Anna').click();
      await bet(anna, 1, 'Carta');
      await expect(cardsIn(mine(anna))).toHaveCount(2);
      // The second card is still on its way: the next tap is taken all the same
      await card(anna).click();
      await expect(cardsIn(mine(anna))).toHaveCount(3);
      await stay(anna).click();
      await card(marco).click();
      await expect(cardsIn(mine(marco))).toHaveCount(2);
      await stay(marco).click();
      await expect(said(anna)).toHaveText('Vince il banco: −0,20 €');
      await dealTo(marco, 'a Bruno').click(); // the old cards go away
      await expect(said(anna)).toHaveText('Bruno sta decidendo');
      for (const page of [host, marco, anna]) {
        if (reducedMotion === 'reduce') expect(await moved(page)).toEqual([]);
        else await expect.poll(() => moved(page)).toEqual(expect.arrayContaining(['card-in', 'card-turn', 'card-out']));
        await expect(page.locator('.card-gone')).toHaveCount(0); // nothing of the old hand stays behind
      }
    });
  }
});

test.describe('taps too close together', () => {
  /** Taps a button and, a moment later, whatever `then` is by that time (also a button that was not there). */
  const twice = (page: Page, first: string, then: RegExp) =>
    page.evaluate(async ([a, b]) => {
      const find = (r: RegExp) => [...document.querySelectorAll('button')].find(e => r.test(e.textContent!.trim()));
      find(new RegExp(`^${a}$`))!.click();
      await new Promise(r => setTimeout(r, 170));
      find(new RegExp(b))?.click();
      await new Promise(r => setTimeout(r, 500));
    }, [first, then.source] as const);

  test('two quick taps on «Carta» draw one card, also when the answer comes in between', async ({ browser }) => {
    const context = await newContext(browser);
    const { marco, anna } = await threePhones(context, ['coppe-1', 'spade-5', 'coppe-2', 'spade-1', 'denari-1']);
    await dealTo(marco, 'ad Anna').click();
    await bet(anna, 1, 'Carta');
    await expect(card(anna)).toBeEnabled();
    // The second tap falls right after the answer: the button is there again, on a new step
    await anna.evaluate(async () => {
      const button = () => [...document.querySelectorAll('button')].find(e => e.textContent!.trim() === 'Carta');
      const drawn = () => document.querySelectorAll('[aria-label="Le tue carte"] .card-row > :not(.card-gone) > .card-slot').length;
      button()!.click();
      while (drawn() < 3) await new Promise(r => requestAnimationFrame(r));
      await new Promise(r => setTimeout(r, 60));
      button()?.click();
      await new Promise(r => setTimeout(r, 700));
    });
    await expect(cardsIn(mine(anna))).toHaveCount(3);
    await expect(card(anna)).toBeEnabled();
  });

  test('a second tap on «Sto» does not deal the next hand', async ({ browser }) => {
    const context = await newContext(browser);
    const { host, anna, link } = await marcoDeals(context, ['coppe-6', 'spade-7']);
    await watchAs(context, link, 'Bruno');
    await dealTo(host, 'ad Anna').click();
    await bet(anna, 1, 'Sto');
    await expect(stay(host)).toBeEnabled();
    await twice(host, 'Sto', /^Dai le carte/);
    await expect(status(host)).toHaveText('Vince il banco: Anna −0,20 €');
    await expect(dealTo(host, 'a Bruno')).toBeEnabled();
  });
});

test('the question about calling off a hand goes away with that hand', async ({ browser }) => {
  const context = await newContext(browser);
  const { host, anna, link } = await marcoDeals(context, ['coppe-6', 'spade-7', 'coppe-5']);
  await dealTo(host, 'ad Anna').click();
  await send(host, anna, link, { kind: 'bet', amountCents: 20 });
  await expect(card(anna)).toBeEnabled();
  await watchAs(context, link, 'Bruno');
  const dialog = host.getByRole('dialog', { name: 'Annullare questa mano?' });
  await host.getByRole('button', { name: 'Annulla questa mano' }).click();
  await expect(dialog).toBeVisible();
  await card(anna).click(); // 11, over: the hand has ended
  await expect(dialog).toBeHidden();
  await dealTo(host, 'a Bruno').click();
  await expect(status(host)).toHaveText('Bruno sta decidendo');
  await expect(dialog).toBeHidden();
});

test('a bet one cent over the pot is not offered', async ({ browser }) => {
  const context = await newContext(browser);
  await allowBanco(context);
  const host = await context.newPage();
  const link = await startWithCards(host, ['Marco', 'Anna']); // 0,40 in the pot: 0,41 − 0,40 is a hair under a cent
  await iAm(host, 'Marco');
  const anna = await watchAs(context, link, 'Anna');
  await dealTo(host, 'ad Anna').click();
  await anna.getByRole('button', { name: /^Banco − 0,20 €/ }).click();
  await anna.getByRole('button', { name: 'Aggiungi 0,10 €' }).click();
  await anna.getByRole('button', { name: 'Aggiungi 0,10 €' }).click();
  await expect(anna.getByRole('button', { name: /^Sto punti 0,40 €/ })).toBeEnabled();
  for (const coin of ['0,05', '0,10', '0,20']) await expect(anna.getByRole('button', { name: `Aggiungi ${coin} €` })).toBeDisabled();
});

test('«Bene banco» and «Carta e banco» bet the whole pot, after seeing the own card', async ({ browser }) => {
  const context = await newContext(browser);
  await allowBanco(context);
  const { host, anna, link } = await marcoDeals(context, ['coppe-5', 'spade-6', 'bastoni-1', 'coppe-4', 'spade-7']);
  const bruno = await watchAs(context, link, 'Bruno');
  await dealTo(host, 'ad Anna').click();
  await expect(anna.getByRole('img', { name: 'Cinque di coppe' })).toBeVisible();
  await anna.getByRole('button', { name: 'Carta e banco punti 0,60 €' }).click();
  await expect(anna.getByText('Hai puntato 0,60 €: tutto il banco')).toBeVisible();
  await expect(worth(mine(anna), '6 punti')).toBeVisible(); // the card came with the same tap
  await stay(anna).click();
  await stay(host).click(); // a tie: the bank wins
  await expect(hostPot(host)).toHaveText('1,20 €');
  await dealTo(host, 'a Bruno').click();
  await bruno.getByRole('button', { name: 'Bene banco punti 1,20 €' }).click();
  await expect(cardsIn(panel(host, 'Bruno'))).toHaveCount(1);
  await expect(status(host)).toHaveText('Tocca a te!');
});

test('the cards fly in without widening the page of who looks on, which would swell the table', async ({ browser }) => {
  // As on a real phone: there a page wider than the screen is laid out again, with the coins' canvas
  const context = await newContext(browser, { viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true });
  const host = await context.newPage();
  await stackDeck(host, ['coppe-2', 'spade-2', 'bastoni-1', 'denari-1']);
  const link = await startWithCards(host);
  const marco = await watchAs(context, link, 'Marco');
  const anna = await watchAs(context, link, 'Anna');
  const bruno = await watchAs(context, link, 'Bruno');
  await expect(bruno.getByTestId('watch-table')).toBeVisible();
  await bruno.evaluate(() => {
    const w = window as unknown as { widest: number };
    w.widest = innerWidth;
    const look = () => { w.widest = Math.max(w.widest, innerWidth, document.documentElement.scrollWidth); requestAnimationFrame(look); };
    look();
  });
  await dealTo(marco, 'ad Anna').click();
  await anna.getByRole('button', { name: /^Imposta/ }).click();
  await anna.getByRole('button', { name: /^Sto/ }).click();
  for (const held of [2, 3]) {
    await marco.getByRole('button', { name: 'Carta', exact: true }).click();
    await expect(cardsIn(panel(bruno, 'Marco'))).toHaveCount(held);
    await bruno.waitForTimeout(500); // the flight
  }
  expect(await bruno.evaluate(() => (window as unknown as { widest: number }).widest)).toBe(360);
  await context.close();
});
