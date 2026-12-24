// Phase 2 in the browser: the challenger proposes the bet from their own phone, and the dealer sees how
// many phones are connected. The dealer's phone only fills its bet field: it never plays a hand.
import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import {
  APP,
  balance,
  closeSharePanel,
  newContext,
  newPhone,
  openSharePanel,
  potOf,
  roomIdOf,
  startShared,
  watchAs,
} from './helpers';

const CHANNEL = '7-e-mezzo:canale-locale:';

// The dealer's phone
const notice = (host: Page) => host.getByTestId('proposal-notice');
const hostPot = (host: Page) => host.getByTestId('pot-total');
// The bet as it stands, with the keys out or put away
const fieldAmount = (host: Page, amount: string) => host.getByTestId('bet-amount').filter({ hasText: new RegExp(`^${amount}$`) });
const editBet = (host: Page) => host.getByRole('button', { name: 'Modifica' });
const editDone = (host: Page) => host.getByRole('button', { name: /^Fatto/ });
const clearBet = (host: Page) => host.getByRole('button', { name: /tocca per azzerare/ }).click();
const coinKey = (host: Page) => host.getByRole('button', { name: 'Aggiungi 0,20 €' });
const dealerWins = (host: Page) => host.getByRole('button', { name: /Vince il banco/ });
const useIt = (host: Page) => host.getByRole('button', { name: 'Usa', exact: true });
const chooseChallenger = (host: Page, name: string) =>
  host.getByRole('group', { name: 'Chi gioca' }).getByRole('button', { name }).click();

// A viewer's phone
const myTurn = (viewer: Page) => viewer.getByRole('heading', { name: 'Tocca a te' });
const proposeButton = (viewer: Page) => viewer.getByRole('button', { name: /^Proponi/ });
const outcome = (viewer: Page) => viewer.getByTestId('proposal-outcome');
const addCoin = (page: Page, amount: string) => page.getByRole('button', { name: `Aggiungi ${amount}` }).click();
const accepted = (amount: string) => `Il banco ha ricevuto la tua proposta di ${amount}.`;
const changed = (amount: string) => `Il banco ha cambiato la tua puntata: ${amount}.`;

async function proposeTyped(viewer: Page, text: string) {
  const field = viewer.getByLabel('Puntata in euro');
  if (!(await field.isVisible())) await viewer.getByRole('button', { name: 'Altro' }).click();
  await field.fill(text);
  await proposeButton(viewer).click();
}

// What the local channel holds for a room
const roomSnapshot = (page: Page, roomId: string) =>
  page.evaluate(key => {
    const room = JSON.parse(localStorage.getItem(key)!) as { json: string };
    return JSON.parse(room.json) as { seq: number; challengerId: string; players: Array<{ id: string; name: string }> };
  }, CHANNEL + roomId);

// The answers written on the proposals of a room, one per phone that has proposed
const answersIn = (page: Page, roomId: string) =>
  page.evaluate(
    prefix =>
      Object.keys(localStorage)
        .filter(key => key.startsWith(prefix))
        .map(key => (JSON.parse(localStorage.getItem(key)!) as { result?: string }).result),
    `${CHANNEL}proposte:${roomId}:`,
  );

const channelKeys = (page: Page, roomId: string) =>
  page.evaluate(
    ([prefix, id]) => Object.keys(localStorage).filter(key => key.startsWith(prefix) && key.includes(id)),
    [CHANNEL, roomId],
  );

/** A proposal written by hand, as a phone with a modified app could, with the `seq` of the given snapshot. */
async function writeProposal(
  page: Page,
  roomId: string,
  proposal: { uid: string; player: string; amountCents: number; snapshotSeq?: number },
) {
  const snapshot = await roomSnapshot(page, roomId);
  const playerId = snapshot.players.find(p => p.name === proposal.player)!.id;
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, JSON.stringify({ ...JSON.parse(value), at: Date.now() })),
    [
      `${CHANNEL}proposte:${roomId}:${proposal.uid}`,
      JSON.stringify({ playerId, amountCents: proposal.amountCents, seq: (proposal.snapshotSeq ?? snapshot.seq) * 1000 }),
    ],
  );
}

/**
 * A proposal reaches the dealer's page and the dealer picks another challenger, in the order asked, in
 * one task of the page: no render can happen between the two.
 */
async function proposalMeetsTap(
  host: Page,
  roomId: string,
  proposal: { uid: string; player: string; amountCents: number },
  tap: string,
  order: 'proposal first' | 'tap first',
) {
  const snapshot = await roomSnapshot(host, roomId);
  const playerId = snapshot.players.find(p => p.name === proposal.player)!.id;
  const value = { playerId, amountCents: proposal.amountCents, seq: snapshot.seq * 1000 };
  await host.evaluate(
    ([key, json, name, first]) => {
      const arrive = () => {
        localStorage.setItem(key, JSON.stringify({ ...JSON.parse(json), at: Date.now() }));
        dispatchEvent(new StorageEvent('storage', { key })); // as another tab's write would
      };
      const choose = () =>
        [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Chi gioca"] button')]
          .find(button => button.getAttribute('aria-label') === name)!
          .click();
      for (const step of first === 'proposal first' ? [arrive, choose] : [choose, arrive]) step();
    },
    [`${CHANNEL}proposte:${roomId}:${proposal.uid}`, JSON.stringify(value), tap, order] as const,
  );
}

const answerTo = (page: Page, roomId: string, uid: string) =>
  page.evaluate(
    key => (JSON.parse(localStorage.getItem(key) ?? '{}') as { result?: string }).result,
    `${CHANNEL}proposte:${roomId}:${uid}`,
  );

test("a proposal fills the dealer's field and only the dealer plays the hand", async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const viewer = await watchAs(context, link, 'Giocatore 2');

  // What the outcome buttons are like in the very render that brings the proposal in
  await host.evaluate(() => {
    new MutationObserver((_, observer) => {
      if (!document.querySelector('[data-testid="proposal-notice"]')) return;
      const buttons = [...document.querySelectorAll<HTMLButtonElement>('button.outcome-btn')];
      document.body.dataset.atNotice = buttons.map(b => (b.disabled ? 'locked' : 'free')).join(' ');
      const close = [...document.querySelectorAll('button')].find(b => b.textContent!.startsWith('Chiudi banco'))!;
      document.body.dataset.closeAtNotice = close.disabled ? 'locked' : 'free';
      observer.disconnect();
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });

  await addCoin(viewer, '0,20 €');
  await addCoin(viewer, '0,20 €');
  await viewer.getByRole('button', { name: 'Proponi 0,40 €' }).click();

  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,40 €');
  await expect(fieldAmount(host, '0,40 €')).toBeVisible();
  await expect(outcome(viewer)).toHaveText(accepted('0,40 €'));
  // The amount changed by itself under the dealer's finger: for a moment no hand can be played
  await expect(host.locator('body')).toHaveAttribute('data-at-notice', 'locked locked');
  await expect(host.locator('body')).toHaveAttribute('data-close-at-notice', 'free');
  await expect(dealerWins(host)).toBeEnabled();

  // Nothing has been played: the proposal moved no money
  await expect(hostPot(host)).toHaveText('0,80 €');
  await expect(potOf(viewer)).toHaveText('0,80 €');
  await expect(balance(viewer)).toHaveText('−0,20 €');

  await dealerWins(host).click();
  await expect(hostPot(host)).toHaveText('1,20 €');
  await expect(potOf(viewer)).toHaveText('1,20 €');
  await expect(balance(viewer)).toHaveText('−0,60 €');
  await expect(notice(host)).toHaveCount(0);
  await expect(myTurn(viewer)).toHaveCount(0);
  await context.close();
});

test('the proposal notice is announced, readable and on the same row', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await host.setViewportSize({ width: 375, height: 667 });
  const long = 'Massimiliano Bartolomeo Della Rovere';
  const link = await startShared(host, ['Anna', long]);
  await chooseChallenger(host, long);
  const viewer = await watchAs(context, link, long);

  // The region screen readers listen to is there before anything is said in it
  const region = host.locator('.hand-controls [role="status"]');
  await expect(region).toHaveCount(1);
  await expect(region).toHaveText('');
  await region.evaluate(el => el.setAttribute('data-here-before', 'yes'));
  const row = host.getByRole('button', { name: /tocca per azzerare/ }).locator('..');
  const height = (await row.boundingBox())!.height;

  await addCoin(host, '0,20 €');
  await proposeTyped(viewer, '0,40');
  await expect(region).toHaveText(`${long} propone 0,40 €`);
  await expect(region).toHaveAttribute('data-here-before', 'yes');

  // A gold pill with ink text, no taller than the row was
  const pill = region.locator('..');
  await expect(pill).toHaveCSS('background-color', 'rgb(201, 164, 69)');
  await expect(pill).toHaveCSS('color', 'rgb(26, 38, 32)');
  expect((await row.boundingBox())!.height).toBe(height);

  // The long name is cut short, never the amount that follows it
  const cut = (element: Element) => element.scrollWidth > element.clientWidth;
  const [name, amount] = [notice(host).locator('span').first(), notice(host).locator('span').last()];
  expect(await name.evaluate(cut)).toBe(true);
  expect(await amount.evaluate(cut)).toBe(false);
  await expect(amount).toBeInViewport({ ratio: 1 });
  await expect(pill).toBeInViewport({ ratio: 1 });

  // Taken: the keys go, and the same live region stays beside the big amount
  await useIt(host).click();
  await expect(region).toHaveAttribute('data-here-before', 'yes');
  await expect(region).toHaveText(`${long} propone 0,40 €`);
  await expect(fieldAmount(host, '0,40 €')).toBeInViewport({ ratio: 1 });
  await expect(editBet(host)).toBeInViewport({ ratio: 1 });
  expect((await editBet(host).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(pill).toBeInViewport({ ratio: 1 });
  expect(await host.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await context.close();
});

test("the dealer's own amount is kept, and the proposed one is a tap away", async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await host.setViewportSize({ width: 375, height: 667 });
  const link = await startShared(host);
  const viewer = await watchAs(context, link, 'Giocatore 2');
  const row = host.getByRole('button', { name: /tocca per azzerare/ }).locator('..');
  const height = (await row.boundingBox())!.height;

  // Said aloud and typed by the dealer before the proposal arrives
  await addCoin(host, '0,20 €');
  await proposeTyped(viewer, '0,40');
  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,40 €');
  await expect(outcome(viewer)).toHaveText(accepted('0,40 €'));
  await expect(fieldAmount(host, '0,20 €')).toBeVisible();
  await expect(dealerWins(host)).toBeEnabled();
  const target = (await useIt(host).boundingBox())!;
  expect(target.width).toBeGreaterThanOrEqual(44);
  expect(target.height).toBeGreaterThanOrEqual(44);
  // The whole box answers to the finger: nothing around the pill lies over its edges
  expect(
    await useIt(host).evaluate(button => {
      const { left, right, top, bottom } = button.getBoundingClientRect();
      const [x, y] = [(left + right) / 2, (top + bottom) / 2];
      return [[x, top + 1], [x, bottom - 1], [left + 1, y], [right - 1, y]].map(([px, py]) =>
        button.contains(document.elementFromPoint(px, py)),
      );
    }),
  ).toEqual([true, true, true, true]);
  expect((await row.boundingBox())!.height).toBe(height);

  // The dealer's own tap: the amount is written and no button is locked for it
  await host.evaluate(() => {
    document.body.dataset.everLocked = 'no';
    new MutationObserver((_, observer) => {
      const buttons = [...document.querySelectorAll<HTMLButtonElement>('button.outcome-btn')];
      if (!buttons.some(b => b.disabled)) return;
      document.body.dataset.everLocked = 'yes';
      observer.disconnect(); // writing on the body is itself a change it would hear
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await useIt(host).click();
  await expect(fieldAmount(host, '0,40 €')).toBeVisible();
  await expect(useIt(host)).toHaveCount(0);
  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,40 €');
  await expect(host.locator('body')).toHaveAttribute('data-ever-locked', 'no');

  // Changed again by the dealer: the notice stays, and so does the way back
  await editBet(host).click();
  await addCoin(host, '0,20 €');
  await expect(fieldAmount(host, '0,60 €')).toBeVisible();
  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,40 €');
  await useIt(host).click();
  await expect(fieldAmount(host, '0,40 €')).toBeVisible();
  await context.close();
});

test('«Modifica» brings the keys back, and no hand is played until «Fatto»', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  await host.setViewportSize({ width: 375, height: 667 });
  const link = await startShared(host);
  const viewer = await watchAs(context, link, 'Giocatore 2');
  await viewer.setViewportSize({ width: 375, height: 560 });

  // The bet is there: the keys are away
  await proposeTyped(viewer, '0,40');
  await expect(fieldAmount(host, '0,40 €')).toBeVisible();
  await expect(coinKey(host)).toHaveCount(0);
  await expect(dealerWins(host)).toBeEnabled();

  await editBet(host).click();
  await expect(coinKey(host)).toBeVisible();
  await expect(dealerWins(host)).toBeDisabled();
  await expect(host.getByText('Premi «Fatto» per giocare la mano')).toBeVisible();
  await expect(editDone(host)).toHaveText('Fatto');
  await clearBet(host);
  await expect(editDone(host)).toBeDisabled();
  await addCoin(host, '0,20 €');
  await expect(editDone(host)).toHaveText('Fatto · avvisa Giocatore 2');
  // Everything is still on screen on a small phone
  await expect(dealerWins(host)).toBeInViewport({ ratio: 1 });

  // A proposal that arrives meanwhile is offered, not written
  await proposeTyped(viewer, '0,60');
  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,60 €');
  await expect(fieldAmount(host, '0,20 €')).toBeVisible();
  await expect(useIt(host)).toBeVisible();
  await expect(dealerWins(host)).toBeDisabled();

  await host.getByRole('button', { name: "Lascia com'era" }).click();
  await expect(fieldAmount(host, '0,40 €')).toBeVisible();
  await expect(coinKey(host)).toHaveCount(0);
  await expect(dealerWins(host)).toBeEnabled();
  // Nothing has changed for the player
  await expect(outcome(viewer)).toHaveText(accepted('0,60 €'));

  // «Fatto» keeps the new amount, and that is what is played
  await editBet(host).click();
  await clearBet(host);
  await addCoin(host, '0,20 €');
  await editDone(host).click();
  await expect(fieldAmount(host, '0,20 €')).toBeVisible();
  await expect(coinKey(host)).toHaveCount(0);
  // ...and the phone that proposed is told, on screen
  await expect(outcome(viewer)).toHaveText(changed('0,20 €'));
  await expect(outcome(viewer)).toBeInViewport({ ratio: 1 });
  // Taking the proposed amount after all takes the notice back
  await useIt(host).click();
  await expect(outcome(viewer)).toHaveText(accepted('0,60 €'));
  await editBet(host).click();
  await clearBet(host);
  await addCoin(host, '0,20 €');
  await editDone(host).click();
  await expect(outcome(viewer)).toHaveText(changed('0,20 €'));

  await dealerWins(host).click();
  await expect(hostPot(host)).toHaveText('1,00 €');
  await expect(outcome(viewer)).toHaveText('');
  // The next turn starts with the keys out again
  await expect(coinKey(host)).toBeVisible();
  await context.close();
});

test('a phone that keeps sending does not keep the buttons locked', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const roomId = roomIdOf(link);
  const viewer = await watchAs(context, link, 'Giocatore 2');
  const send = (amountCents: number) =>
    writeProposal(viewer, roomId, { uid: 'insistente', player: 'Giocatore 2', amountCents });

  await send(20);
  await expect(fieldAmount(host, '0,20 €')).toBeVisible();
  await expect(dealerWins(host)).toBeEnabled();
  // At once another amount: offered, not written
  await send(40);
  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,40 €');
  await expect(fieldAmount(host, '0,20 €')).toBeVisible();
  await expect(useIt(host)).toBeVisible();
  await expect(dealerWins(host)).toBeEnabled();

  // After a while the next one is written again
  await host.waitForTimeout(3100);
  await send(60);
  await expect(fieldAmount(host, '0,60 €')).toBeVisible();
  await expect(useIt(host)).toHaveCount(0);
  await send(40);
  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,40 €');
  await expect(fieldAmount(host, '0,60 €')).toBeVisible();

  // What a proposal wrote does not stay for another player, although a newer one is on the notice
  await chooseChallenger(host, 'Anna');
  await expect(fieldAmount(host, '0,00 €')).toBeVisible();
  await expect(notice(host)).toHaveCount(0);
  await context.close();
});

test('the propose button is there only on your turn', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const anna = await watchAs(context, link, 'Anna');

  await expect(anna.getByText('Tocca a Giocatore 2')).toBeVisible();
  await expect(proposeButton(anna)).toHaveCount(0);

  await chooseChallenger(host, 'Anna');
  await expect(myTurn(anna)).toBeVisible();
  await addCoin(anna, '0,20 €');
  await proposeButton(anna).click();
  await expect(notice(host)).toHaveText('Anna propone 0,20 €');

  // The dealer picks someone else: Anna's amount does not stay in the field for another player
  await chooseChallenger(host, 'Giocatore 2');
  await expect(notice(host)).toHaveCount(0);
  await expect(fieldAmount(host, '0,00 €')).toBeVisible();
  await expect(proposeButton(anna)).toHaveCount(0);
  await expect(anna.getByText('Tocca a Giocatore 2')).toBeVisible();
  await context.close();
});

test("a proposal and the dealer's change of challenger at the same moment", async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const roomId = roomIdOf(link);
  const published = (name: string) =>
    expect
      .poll(async () => {
        const snapshot = await roomSnapshot(host, roomId);
        return snapshot.players.find(p => p.id === snapshot.challengerId)?.name;
      })
      .toBe(name);
  await published('Giocatore 2');

  // Accepted, then the dealer turns to Anna: the amount does not stay in the field for Anna
  const first = { uid: 'uno', player: 'Giocatore 2', amountCents: 40 };
  await proposalMeetsTap(host, roomId, first, 'Anna', 'proposal first');
  await expect.poll(() => answerTo(host, roomId, first.uid)).toBe('accepted');
  await expect(fieldAmount(host, '0,00 €')).toBeVisible();
  await expect(notice(host)).toHaveCount(0);

  // The dealer turns to Bruno, then Anna's proposal arrives: it is not for the player on screen
  await published('Anna');
  const second = { uid: 'due', player: 'Anna', amountCents: 40 };
  await proposalMeetsTap(host, roomId, second, 'Bruno', 'tap first');
  await expect.poll(() => answerTo(host, roomId, second.uid)).toBe('rejected');
  await expect(fieldAmount(host, '0,00 €')).toBeVisible();
  await expect(notice(host)).toHaveCount(0);
  await context.close();
});

test('when your turn starts, the propose button is brought on screen, once', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const roomId = roomIdOf(link);
  const viewer = await watchAs(context, link, 'Anna');
  await viewer.setViewportSize({ width: 375, height: 560 }); // a phone, with the browser's bars

  await chooseChallenger(host, 'Anna');
  await expect(myTurn(viewer)).toBeVisible();
  await expect(proposeButton(viewer)).toBeInViewport({ ratio: 1 });

  // The page is not pulled back while the same turn lasts, whatever is published
  await viewer.evaluate(() => scrollTo(0, 0));
  await host.evaluate(key => {
    const room = JSON.parse(localStorage.getItem(key)!) as { owner: string; json: string };
    const snapshot = JSON.parse(room.json) as { seq: number; players: Array<{ name: string }> };
    snapshot.seq++;
    snapshot.players.find(p => p.name === 'Bruno')!.name = 'Brunello';
    localStorage.setItem(key, JSON.stringify({ ...room, json: JSON.stringify(snapshot) }));
  }, CHANNEL + roomId);
  await expect(viewer.getByText('Brunello')).toBeVisible();
  expect(await viewer.evaluate(() => scrollY)).toBe(0);

  // Another turn of the same player is a new start
  await addCoin(host, '0,20 €');
  await dealerWins(host).click();
  await expect(myTurn(viewer)).toHaveCount(0);
  await viewer.evaluate(() => scrollTo(0, 0));
  await host.getByRole('button', { name: "Annulla l'ultima mossa" }).click();
  await chooseChallenger(host, 'Anna');
  await expect(myTurn(viewer)).toBeVisible();
  await expect(proposeButton(viewer)).toBeInViewport({ ratio: 1 });
  await context.close();
});

test('an old proposal is refused', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const roomId = roomIdOf(link);
  const viewer = await watchAs(context, link, 'Giocatore 2');

  // The turn passes and comes back (a hand, then its undo): what was proposed before is stale
  const before = await roomSnapshot(viewer, roomId);
  await addCoin(host, '0,20 €');
  await dealerWins(host).click();
  await expect(potOf(viewer)).toHaveText('1,00 €');
  await host.getByRole('button', { name: "Annulla l'ultima mossa" }).click();
  await expect(potOf(viewer)).toHaveText('0,80 €');
  await expect(myTurn(viewer)).toBeVisible();

  const stale = { uid: 'telefono-finto', player: 'Giocatore 2', amountCents: 40 };
  await writeProposal(viewer, roomId, { ...stale, snapshotSeq: before.seq });
  await expect.poll(() => answerTo(viewer, roomId, stale.uid)).toBe('rejected');
  await expect(fieldAmount(host, '0,00 €')).toBeVisible();
  await expect(notice(host)).toHaveCount(0);

  // The same proposal made on what is on the table now is taken: only its age was wrong
  await writeProposal(viewer, roomId, stale);
  await expect.poll(() => answerTo(viewer, roomId, stale.uid)).toBe('accepted');
  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,40 €');
  await context.close();
});

test('the bet cannot be below the ante or above the pot', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const roomId = roomIdOf(link);
  const viewer = await watchAs(context, link, 'Giocatore 2');

  // On the viewer's phone: ante 0,20, pot 0,80
  const hint = viewer.getByText(/^Punta almeno/);
  await expect(proposeButton(viewer)).toBeDisabled();
  await expect(hint).toHaveText('Punta almeno 0,20 €: poi si sbloccano anche 5c e 10c');
  await expect(viewer.getByRole('button', { name: 'Aggiungi 0,05 €' })).toBeDisabled();
  await expect(viewer.getByRole('button', { name: 'Aggiungi 1,00 €' })).toBeDisabled();
  await viewer.getByRole('button', { name: 'Altro' }).click();
  const field = viewer.getByLabel('Puntata in euro');
  await field.fill('0,10');
  await expect(proposeButton(viewer)).toBeDisabled();
  await expect(hint).toHaveText('Punta almeno 0,20 €');
  await field.fill('0,90');
  await expect(viewer.getByRole('alert')).toContainText('La puntata non può superare il piatto!');
  await expect(proposeButton(viewer)).toBeDisabled();
  // The first giro: the whole pot is «banco», which cannot be called yet
  await field.fill('0,80');
  await expect(viewer.getByRole('alert')).toContainText('Al primo giro si punta al massimo 0,60 €');
  await expect(proposeButton(viewer)).toBeDisabled();
  await field.fill('0,60');
  await expect(proposeButton(viewer)).toBeEnabled();
  await field.fill('0,20');
  await expect(proposeButton(viewer)).toBeEnabled();
  await expect(hint).toHaveCount(0);

  // And on the dealer's, which does not trust the page that wrote the proposal
  for (const [uid, amountCents] of [['poco', 10], ['troppo', 90], ['banco', 80]] as const) {
    await writeProposal(viewer, roomId, { uid, player: 'Giocatore 2', amountCents });
    await expect.poll(() => answerTo(viewer, roomId, uid)).toBe('rejected');
  }
  await expect(fieldAmount(host, '0,00 €')).toBeVisible();
  await expect(notice(host)).toHaveCount(0);

  await proposeButton(viewer).click();
  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,20 €');
  await context.close();
});

// One phone for each player
const whoAreYou = (viewer: Page) => viewer.getByRole('heading', { name: 'Chi sei?' });
const nameChoice = (viewer: Page, name: string) => viewer.getByRole('button', { name, exact: true });
const heldName = (viewer: Page, name: string) =>
  viewer.getByRole('button', { name: new RegExp(`^${name}.*già su un altro telefono`) });

test("a player is on one phone: the others cannot pick that name", async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const first = await watchAs(context, link, 'Giocatore 2');
  const second = await newPhone(context, link);

  await expect(heldName(second, 'Giocatore 2')).toBeDisabled();
  expect((await heldName(second, 'Giocatore 2').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(nameChoice(second, 'Anna')).toBeEnabled();
  await expect(second.getByRole('alert')).toHaveCount(0); // it never chose: nothing to explain

  // "Non sei tu?" alone lets nothing go, and the phone's own name stays open to it
  await first.getByRole('button', { name: 'Non sei tu?' }).click();
  await expect(nameChoice(first, 'Giocatore 2')).toBeEnabled();
  await expect(heldName(second, 'Giocatore 2')).toBeDisabled();

  // Another name is picked: the first one is free, the new one is not
  await nameChoice(first, 'Anna').click();
  await expect(balance(first)).toBeVisible();
  await expect(nameChoice(second, 'Giocatore 2')).toBeEnabled();
  await expect(heldName(second, 'Anna')).toBeDisabled();

  // Leaving the page lets the name go
  await first.close({ runBeforeUnload: true });
  await expect(nameChoice(second, 'Anna')).toBeEnabled();
  await context.close();
});

test('a reload keeps the name, without asking again', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  // Opened before the first chooses: a new phone clears the choice remembered in the shared storage
  const second = await newPhone(context, link);
  const first = await watchAs(context, link, 'Anna');
  await expect(heldName(second, 'Anna')).toBeDisabled();

  // Watched from the first moment of the reloaded page: the question must not even flash by
  await first.addInitScript(() => {
    new MutationObserver(() => {
      if ([...document.querySelectorAll('h1')].some(h => h.textContent === 'Chi sei?')) {
        sessionStorage.setItem('e2e:domanda', 'si');
      }
    }).observe(document, { subtree: true, childList: true });
  });
  await first.reload();
  await expect(balance(first)).toBeVisible();
  await expect(heldName(second, 'Anna')).toBeDisabled();
  await first.waitForTimeout(500);
  await expect(balance(first)).toBeVisible();
  expect(await first.evaluate(() => sessionStorage.getItem('e2e:domanda'))).toBeNull();
  await context.close();
});

test('a remembered name that is now on another phone: asks again, and says why', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const first = await watchAs(context, link, 'Anna');

  // This page finds the same choice remembered (the pages share their storage)
  const second = await context.newPage();
  await second.goto(link);
  await expect(whoAreYou(second)).toBeVisible();
  await expect(second.getByRole('alert')).toHaveText('Anna è già su un altro telefono.');
  await expect(heldName(second, 'Anna')).toBeDisabled();
  await expect(balance(first)).toBeVisible(); // the first keeps it

  // Another name ends the matter
  await nameChoice(second, 'Bruno').click();
  await expect(balance(second)).toBeVisible();
  await second.getByRole('button', { name: 'Non sei tu?' }).click();
  await expect(second.getByRole('alert')).toHaveCount(0);
  await expect(heldName(second, 'Anna')).toBeDisabled();
  await context.close();
});

test('a phone that comes back to find its name taken is asked again', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const first = await watchAs(context, link, 'Anna');
  const second = await newPhone(context, link);
  await expect(heldName(second, 'Anna')).toBeDisabled();

  // The first is put away: the name is free, and the second takes it
  await first.evaluate(() => dispatchEvent(new Event('pagehide')));
  await nameChoice(second, 'Anna').click();
  await expect(balance(second)).toBeVisible();
  await first.evaluate(() => dispatchEvent(new Event('pageshow')));

  await expect(whoAreYou(first)).toBeVisible();
  await expect(first.getByRole('alert')).toHaveText('Anna è già su un altro telefono.');
  await expect(balance(second)).toBeVisible();

  // Free again, the message goes and the name can be picked
  await second.close({ runBeforeUnload: true });
  await expect(first.getByRole('alert')).toHaveCount(0);
  await nameChoice(first, 'Anna').click();
  await expect(balance(first)).toBeVisible();
  await context.close();
});

test('after an undo the player can propose again', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const viewer = await watchAs(context, link, 'Giocatore 2');

  await proposeTyped(viewer, '0,20');
  await expect(outcome(viewer)).toHaveText(accepted('0,20 €'));
  await dealerWins(host).click();
  await expect(potOf(viewer)).toHaveText('1,00 €');

  await host.getByRole('button', { name: "Annulla l'ultima mossa" }).click();
  await expect(potOf(viewer)).toHaveText('0,80 €');
  await expect(myTurn(viewer)).toBeVisible();
  // The turn is back, but not what was said in it
  await expect(outcome(viewer)).toHaveText('');
  await expect(notice(host)).toHaveCount(0);
  await expect(fieldAmount(host, '0,00 €')).toBeVisible();

  await proposeTyped(viewer, '0,40');
  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,40 €');
  await expect(outcome(viewer)).toHaveText(accepted('0,40 €'));
  await context.close();
});

test('a proposal still works after the dealer reloads', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const viewer = await watchAs(context, link, 'Giocatore 2');

  await proposeTyped(viewer, '0,20');
  await expect(outcome(viewer)).toHaveText(accepted('0,20 €'));

  // To know when the viewer has heard from the reloaded dealer (nothing on its screen changes)
  await viewer.evaluate(key => {
    addEventListener('storage', event => {
      if (event.key === key) document.body.dataset.republished = 'yes';
    });
  }, CHANNEL + roomIdOf(link));
  await host.goto(APP);
  await host.getByRole('button', { name: 'Riprendi' }).click();
  await expect(viewer.locator('body')).toHaveAttribute('data-republished', 'yes');

  // The answered proposal is still in the room: it is not applied a second time. The new page's field
  // is empty, so the player is no longer told that the bank has the bet
  await expect(fieldAmount(host, '0,00 €')).toBeVisible();
  await expect(notice(host)).toHaveCount(0);
  await expect(outcome(viewer)).toHaveText('Proposta di 0,20 € rifiutata: riprova.');

  await proposeTyped(viewer, '0,40');
  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,40 €');
  await expect(outcome(viewer)).toHaveText(accepted('0,40 €'));
  await context.close();
});

test('after a reload, a bet already played is not said to be refused', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const roomId = roomIdOf(link);
  const viewer = await watchAs(context, link, 'Giocatore 2');

  await proposeTyped(viewer, '0,20');
  await expect(outcome(viewer)).toHaveText(accepted('0,20 €'));
  await dealerWins(host).click();
  await expect(potOf(viewer)).toHaveText('1,00 €');

  await host.goto(APP);
  await host.getByRole('button', { name: 'Riprendi' }).click();
  await expect.poll(() => answersIn(viewer, roomId)).toEqual(['rejected']);
  // The next hand reaches the viewer after that answer did: nothing is said about the old bet
  await addCoin(host, '0,20 €');
  await dealerWins(host).click();
  await expect(potOf(viewer)).toHaveText('1,20 €');
  await expect(outcome(viewer)).toHaveText('');
  await context.close();
});

test('the dealer sees how many phones are connected', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  await openSharePanel(host);
  const count = host.getByTestId('viewer-count');
  await expect(count).toHaveText('Nessun telefono collegato');

  // A phone counts as soon as it has the table, before saying who it is
  const first = await context.newPage();
  await first.goto(link);
  await expect(first.getByRole('heading', { name: 'Chi sei?' })).toBeVisible();
  await expect(count).toHaveText('1 telefono collegato');

  const second = await watchAs(context, link, 'Anna');
  await expect(count).toHaveText('2 telefoni collegati');

  await second.close({ runBeforeUnload: true }); // the page gets to say goodbye, as on a phone
  await expect(count).toHaveText('1 telefono collegato');

  await closeSharePanel(host);
  await host.getByRole('button', { name: 'Menu' }).click();
  await expect(host.getByRole('menuitem', { name: 'Condividi partita' })).toContainText('1 telefono collegato');
  await context.close();
});

test('stopping sharing removes proposals and presence', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const roomId = roomIdOf(link);
  const viewer = await watchAs(context, link, 'Giocatore 2');

  await proposeTyped(viewer, '0,20');
  await expect(outcome(viewer)).toHaveText(accepted('0,20 €'));
  // The room, one proposal, one connected phone and the player it holds
  await expect.poll(async () => (await channelKeys(host, roomId)).length).toBe(4);

  await openSharePanel(host);
  await host.getByRole('button', { name: 'Smetti di condividere' }).click();
  await expect(viewer.getByText('La partita non esiste o è finita.')).toBeVisible();
  await expect(proposeButton(viewer)).toHaveCount(0);
  await expect.poll(() => channelKeys(host, roomId)).toEqual([]);
  await context.close();
});

test('without network the player cannot propose', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const viewer = await watchAs(context, link, 'Giocatore 2');

  await addCoin(viewer, '0,20 €');
  await addCoin(viewer, '0,20 €');
  await expect(proposeButton(viewer)).toBeEnabled();

  // The dealer does not move while offline: the local channel would still deliver it to the viewer
  await context.setOffline(true);
  await expect(viewer.getByTestId('watch-status')).toContainText('Non aggiornato da');
  await expect(proposeButton(viewer)).toBeDisabled();

  await context.setOffline(false);
  await expect(viewer.getByTestId('watch-status')).toContainText('In diretta');
  await proposeButton(viewer).click();
  await expect(notice(host)).toHaveText('Giocatore 2 propone 0,40 €');
  await expect(outcome(viewer)).toHaveText(accepted('0,40 €'));
  await context.close();
});

// The turn chime is the only sound of the watch page: each one starts two notes
const countNotes = (context: BrowserContext) =>
  context.addInitScript(() => {
    const w = window as unknown as { notes: number };
    w.notes = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      w.notes++;
      start.call(this, when);
    };
  });
const notes = (page: Page) => page.evaluate(() => (window as unknown as { notes: number }).notes);

test('a chime says your turn has started, unless you turn it off', async ({ browser }) => {
  const context = await newContext(browser);
  await countNotes(context);
  const host = await context.newPage();
  const link = await startShared(host); // "Giocatore 2" is up
  const anna = await watchAs(context, link, 'Anna');
  const panel = anna.getByRole('heading', { name: 'Tocca a te' });
  const pick = (name: string) =>
    host.getByRole('group', { name: 'Chi gioca' }).getByRole('button', { name, exact: true }).click();

  await expect(panel).toBeHidden();
  expect(await notes(anna)).toBe(0);

  await pick('Anna');
  await expect(panel).toBeVisible();
  await expect.poll(() => notes(anna)).toBe(2);

  // Once per turn: nothing more while it lasts, and again when the turn comes back
  await anna.waitForTimeout(500);
  expect(await notes(anna)).toBe(2);
  await pick('Bruno');
  await expect(panel).toBeHidden();
  await pick('Anna');
  await expect.poll(() => notes(anna)).toBe(4);

  // Turned off, and remembered after a reload
  await anna.getByRole('button', { name: 'Spegni il suono' }).click();
  await pick('Bruno');
  await expect(panel).toBeHidden();
  await pick('Anna');
  await expect(panel).toBeVisible();
  await anna.waitForTimeout(500);
  expect(await notes(anna)).toBe(4);
  await anna.reload();
  await expect(anna.getByRole('button', { name: 'Accendi il suono' })).toBeVisible();
  await context.close();
});

test('once the dealer has it, the same bet cannot be sent again; another amount can', async ({ browser }) => {
  const context = await newContext(browser);
  const host = await context.newPage();
  const link = await startShared(host);
  const viewer = await watchAs(context, link, 'Giocatore 2');

  await proposeTyped(viewer, '0,40');
  await expect(outcome(viewer)).toHaveText(accepted('0,40 €'));
  await expect(proposeButton(viewer)).toBeDisabled();

  const field = viewer.getByLabel('Puntata in euro');
  await field.fill('0,60');
  await expect(proposeButton(viewer)).toBeEnabled();
  await field.fill('0,40');
  await expect(proposeButton(viewer)).toBeDisabled();
  await context.close();
});
