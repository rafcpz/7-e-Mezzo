// Playing with the app's own cards: the central phone deals and shows the table, each player holds
// their covered card on their own phone. Local channel: each page is one phone.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { APP, closeSharePanel, newContext, openSetup, openSharePanel, roomIdOf, setupWithCards, stackDeck, startWithCards, watchAs } from './helpers';

const CHANNEL = '7-e-mezzo:canale-locale:';
const seat = (page: Page, name: string) => page.getByTestId('seat').and(page.getByRole('button', { name, exact: true }));
const panel = (page: Page, name: string) => page.getByRole('group', { name: `Carte di ${name}` });
const dealTo = (page: Page, who: string) => page.getByRole('button', { name: `Dai le carte ${who}` });
const status = (page: Page) => page.getByTestId('card-status');
const closeBank = (page: Page) => page.getByRole('button', { name: /Chiudi banco e passa il mazzo/ });
const undo = (page: Page) => page.getByRole('button', { name: "Annulla l'ultima mossa" });
const hostPot = (page: Page) => page.getByTestId('pot-total');
const cover = (page: Page) => page.getByRole('button', { name: /^La tua carta coperta/ });

async function iAm(page: Page, name: string) {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: /^Io sono/ }).click();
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

/** What a phone would send, for the player it holds, once it has the table as it is on the central phone. */
async function send(page: Page, link: string, move: Record<string, unknown>) {
  await page.waitForFunction(key => {
    const { table } = JSON.parse(JSON.parse(localStorage.getItem(key)!).json) as { table: { step: number } };
    return table.step === JSON.parse(localStorage.getItem('7-e-mezzo:partita')!).cards.step;
  }, CHANNEL + roomIdOf(link));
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
    const real = host.getByRole('radio', { name: 'Con il nostro mazzo' });
    const app = host.getByRole('radio', { name: /Con le carte dell'app/ });
    await expect(real).toHaveAttribute('aria-checked', 'true');
    await expect(host.getByText('Serve un telefono con internet per ogni giocatore')).toBeVisible();
    await app.click();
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
    await dialog.getByRole('button', { name: 'Annulla' }).click();
    await host.getByRole('button', { name: /Raccogli le puntate/ }).click();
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
  await expect(undo(host)).toBeDisabled();
  await expect(closeBank(host)).toHaveCount(0);
  await expect(host.getByText('Restano 38 carte nel mazzo')).toBeVisible();
  await expect(panel(host, 'Anna').getByRole('img')).toHaveCount(1);

  await send(anna, link, { kind: 'bet', amountCents: 40 });
  await expect(panel(host, 'Anna')).toContainText('0,40 €');
  await send(anna, link, { kind: 'card' });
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
    await expect(panel(host, 'Marco')).toContainText('5');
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
  await send(anna, link, { kind: 'bet', amountCents: 40 });
  await expect(panel(host, 'Anna')).toContainText('0,40 €');
  await send(anna, link, { kind: 'stand' });
  await expect(host.getByRole('heading', { name: "Un'altra carta?" })).toBeVisible();
  await expect(panel(host, 'Marco').getByRole('img', { name: 'Cinque di spade' })).toBeVisible();
  await host.getByRole('button', { name: 'Carta', exact: true }).click();
  await expect(status(host)).toHaveText('Vince Anna: +0,40 €');
  await expect(panel(host, 'Marco')).toContainText('10, sballato');
  await expect(panel(host, 'Anna').getByRole('img', { name: 'Sei di coppe' })).toBeVisible();
  await expect(hostPot(host)).toHaveText('0,20 €');
  await expect(dealTo(host, 'a Bruno')).toBeVisible();

  // Undo takes back the money, never the cards
  await undo(host).click();
  await expect(hostPot(host)).toHaveText('0,60 €');
  await expect(dealTo(host, 'ad Anna')).toBeEnabled();
  await expect(panel(host, 'Anna').getByRole('img')).toHaveCount(0);
  await expect(host.getByText('Restano 37 carte nel mazzo')).toBeVisible();
});

test('the challenger can be the central phone', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await stackDeck(host, ['denari-7', 'spade-5', 'coppe-9', 'spade-2']);
  const link = await startWithCards(host);
  await iAm(host, 'Anna');
  await watchAs(context, link, 'Marco');
  await dealTo(host, 'ad Anna').click();
  await expect(host.getByRole('heading', { name: 'Tocca a te: quanto punti?' })).toBeVisible();
  await expect(host.getByRole('button', { name: 'Punta almeno 0,20 €' })).toBeDisabled();
  await host.getByRole('button', { name: 'Imposta', exact: true }).click();
  await host.getByRole('button', { name: 'Punta 0,20 €' }).click();
  await host.getByRole('button', { name: 'Carta', exact: true }).click();
  // Seven and a half: it stops by itself and is shown at once
  await expect(panel(host, 'Anna').getByRole('img', { name: 'Sette di denari, matta' })).toBeVisible();
  await expect(panel(host, 'Anna')).toContainText('7 e mezzo');
  await expect(status(host)).toHaveText('Marco sta decidendo');
});

test('a hand is called off only after a confirmation, and no money moves', async ({ browser }) => {
  const context = await newContext(browser);
  const { host, anna, link } = await marcoDeals(context, ['coppe-2', 'spade-5']);
  await dealTo(host, 'ad Anna').click();
  await send(anna, link, { kind: 'bet', amountCents: 40 });
  await host.getByRole('button', { name: 'Annulla questa mano' }).click();
  const dialog = host.getByRole('dialog', { name: 'Annullare questa mano?' });
  await dialog.getByRole('button', { name: 'No, si continua' }).click();
  await expect(dialog).toBeHidden();
  await expect(panel(host, 'Anna').getByRole('img')).toHaveCount(1);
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
  await host.getByRole('radio', { name: /Con le carte dell'app/ }).click();
  await host.getByRole('button', { name: '1', exact: true }).click();
  await host.getByRole('button', { name: 'Inizia Partita' }).click();
  await host.getByRole('button', { name: 'Condividi', exact: true }).click();
  const link = await host.getByRole('textbox', { name: 'Link alla partita' }).inputValue();
  await closeSharePanel(host);
  await host.getByRole('button', { name: /Raccogli le puntate/ }).click();
  await iAm(host, 'Giocatore 1');
  await expect(closeBank(host)).not.toContainText('giro finito');
  await host.getByRole('button', { name: 'Salta Giocatore 2 per questo giro' }).click();
  await expect(closeBank(host)).toContainText('1° giro finito');
  await watchAs(context, link, 'Giocatore 2');
  await expect(dealTo(host, 'a Giocatore 2')).toBeEnabled();
  await closeBank(host).click();
  await expect(host.getByRole('button', { name: /Raccogli le puntate/ })).toBeVisible();
  await expect(host.getByRole('button', { name: 'Chi entra, chi esce?' })).toBeVisible();
});

test('a reload in the middle of a hand finds the same cards; without sharing the hand waits', async ({ browser }) => {
  const context = await newContext(browser);
  const { host, anna, link } = await marcoDeals(context, ['coppe-2', 'spade-5', 'bastoni-10']);
  await dealTo(host, 'ad Anna').click();
  await send(anna, link, { kind: 'bet', amountCents: 40 });
  await expect(panel(host, 'Anna')).toContainText('0,40 €');
  await host.reload();
  await host.getByRole('button', { name: 'Riprendi' }).click();
  await expect(panel(host, 'Anna')).toContainText('0,40 €');
  await expect(host.getByText('Restano 38 carte nel mazzo')).toBeVisible();
  await send(anna, link, { kind: 'card' });
  await expect(panel(host, 'Anna').getByRole('img', { name: 'Re di bastoni' })).toBeVisible();

  await openSharePanel(host);
  await host.getByRole('button', { name: 'Smetti di condividere' }).click();
  await closeSharePanel(host);
  await expect(host.getByRole('button', { name: 'Condividi la partita' })).toBeVisible();
  await expect(panel(host, 'Anna')).toContainText('0,40 €');
});

test('with a real deck nothing of the cards is there', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const asked: string[] = [];
  host.on('request', r => asked.push(new URL(r.url()).pathname));
  await openSetup(host);
  await host.getByRole('button', { name: 'Inizia Partita' }).click();
  await host.getByRole('button', { name: /Raccogli le puntate/ }).click();
  await expect(host.getByRole('button', { name: /Vince il banco/ })).toBeVisible();
  await expect(host.getByRole('dialog')).toHaveCount(0);
  expect(asked.some(p => /CardTable|PlayingCard|carte\/art|cardDesk/.test(p))).toBe(false);
  expect(await host.evaluate(() => 'cards' in JSON.parse(localStorage.getItem('7-e-mezzo:partita')!))).toBe(false);
  expect(asked).toContain(APP);
});
