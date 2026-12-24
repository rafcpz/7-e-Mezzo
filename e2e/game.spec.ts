import { test, expect, type Page } from '@playwright/test';
import { addPlayer, allowBanco, challengerWins, dealerWins, fromMenu, setAnte } from './helpers';

const APP = '/7-e-Mezzo/';

// Wait until the canvas stops changing (and has something painted): the rAF loop sleeps when idle.
async function waitForPlateIdle(page: Page) {
  await page.evaluate(async () => {
    const c = document.querySelector('canvas')!;
    const g = c.getContext('2d')!;
    const sig = () => {
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let h = 0, n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 8) { n++; h = (h * 31 + (i & 0xffff) + d[i]) % 1000000007; }
      return `${n}:${h}`;
    };
    let last = sig(), stable = 0;
    for (let t = 0; t < 100; t++) {
      await new Promise((r) => setTimeout(r, 120));
      const cur = sig();
      if (cur === last && !cur.startsWith('0:')) { if (++stable >= 2) return; }
      else { stable = 0; last = cur; }
    }
    throw new Error('plate never went idle');
  });
}

// Longest horizontal run of opaque pixels on the canvas (CSS px): a banknote is much wider than any coin.
async function longestPaintedRun(page: Page) {
  return page.evaluate(() => {
    const c = document.querySelector('canvas')!;
    const g = c.getContext('2d')!;
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let best = 0;
    for (let y = 0; y < c.height; y++) {
      let run = 0;
      for (let x = 0; x < c.width; x++) {
        if (d[(y * c.width + x) * 4 + 3] > 128) { run++; if (run > best) best = run; } else run = 0;
      }
    }
    return best / (c.width / innerWidth);
  });
}

// Plate centre and painted-coin centroid (vertical), in CSS px.
async function plateAndCoins(page: Page) {
  return page.evaluate(() => {
    const c = document.querySelector('canvas')!;
    const g = c.getContext('2d')!;
    const dpr = c.width / innerWidth;
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0, sy = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const a = d[(y * c.width + x) * 4 + 3];
      if (a > 8) { n++; sy += y; }
    }
    const plate = document.querySelector('[style*="aspect-ratio"]')!.getBoundingClientRect();
    return {
      plateCy: plate.top + plate.height / 2,
      coinCy: n ? sy / n / dpr : null,
      scrollY: window.scrollY,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    };
  });
}

async function openSetup(page: Page) {
  await page.goto(APP);
  await expect(page.getByRole('heading', { name: 'Chi gioca' })).toBeVisible();
}

async function startGame(page: Page, opts: { ante?: string; players?: string[] } = {}) {
  await openSetup(page);
  for (const name of opts.players ?? []) {
    await addPlayer(page, name);
  }
  if (opts.ante) await setAnte(page, opts.ante);
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await expect(page.getByRole('button', { name: /Raccogli le imposte/ })).toBeVisible();
  await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
  await expect(page.getByRole('group', { name: 'Chi gioca' })).toBeVisible();
}

const pot = (page: Page) => page.getByTestId('pot-total');

// How many pairs of seats cover one another
const coveredSeats = (page: Page) =>
  page.evaluate(() => {
    const boxes = Array.from(document.querySelectorAll('[data-testid="seat"]'), el => el.getBoundingClientRect());
    return boxes.reduce(
      (n, a, i) => n + boxes.slice(i + 1).filter(b => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).length,
      0,
    );
  });
const undoBtn = (page: Page) => page.getByRole('button', { name: "Annulla l'ultima mossa" });

test('ante, a hand, undo, history and the end-of-night summary', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await startGame(page);
  await expect(pot(page)).toHaveText('0,40 €');
  // «Banco!» is off during the dealer's first giro
  await expect(page.getByRole('button', { name: /^Banco!/ })).toBeDisabled();

  await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await expect(page.getByTestId('bet-amount')).toHaveText('0,20 €');
  await dealerWins(page).click();
  await expect(pot(page)).toHaveText('0,60 €');
  // everyone has played: the next giro starts and «Banco!» is available
  await expect(page.getByRole('button', { name: /^Banco!/ })).toBeEnabled();

  // History shows every move with the pot after it
  await fromMenu(page, 'Storico');
  const history = page.getByRole('dialog', { name: 'Storico' });
  await expect(history).toContainText("Tutti pagano l'imposta (0,20 €)");
  await expect(history).toContainText('Piatto 0,60 €');
  await expect(history).toContainText('Piatto 0,40 €');
  await history.getByRole('button', { name: 'Chiudi lo storico' }).click();

  await undoBtn(page).click();
  await expect(pot(page)).toHaveText('0,40 €');
  // the toast: the screen's other status region (the proposals') is always there, empty
  await expect(page.getByRole('status').filter({ hasText: 'Annullato:' })).toBeVisible();
  await fromMenu(page, 'Storico');
  await expect(history).not.toContainText('perde. Paga al piatto');
  await history.getByRole('button', { name: 'Chiudi lo storico' }).click();

  await fromMenu(page, 'Chiudi la serata');
  const summary = page.getByRole('dialog', { name: 'Riepilogo della serata' });
  await expect(summary).toBeVisible();
  const stats = summary.getByRole('region', { name: 'Statistiche della serata' });
  await expect(stats).toContainText('Chi ha sbancato');
  await expect(stats).toContainText('Vincita più grande');
  await expect(stats).toContainText('Giri da mazziere');
  await expect(stats).toContainText('Giocatore 1');

  // Copy the evening summary for the group chat
  await summary.getByRole('button', { name: /Copia riepilogo/ }).click();
  await expect(summary.getByRole('button', { name: /Copiato!/ })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('7 e Mezzo — Riepilogo della serata');
  expect(copied).toContain('Chi ha sbancato: nessuno');
  expect(copied).toContain('Giri da mazziere: Giocatore 1 0, Giocatore 2 0');

  await summary.getByRole('button', { name: 'Continua a giocare' }).click();
  await expect(summary).toBeHidden();
});

test('the menu closes on Escape and on a tap outside it', async ({ page }) => {
  await startGame(page);
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(menu).toBeVisible();
  await page.mouse.click(20, 20);             // above the menu
  await expect(menu).toBeHidden();
});

test('5 and 10 cent coins unlock once the bet reaches the minimum', async ({ page }) => {
  await allowBanco(page);
  await startGame(page);                       // ante 0,20, pot 0,40
  const c5 = page.getByRole('button', { name: 'Aggiungi 0,05 €' });
  const c10 = page.getByRole('button', { name: 'Aggiungi 0,10 €' });
  const dealerWinsKey = dealerWins(page);
  const playerWins = challengerWins(page);
  await expect(c5).toBeDisabled();
  await expect(c10).toBeDisabled();
  await expect(playerWins).toContainText('almeno 0,20 €');
  await expect(dealerWinsKey).toBeDisabled();
  await expect(playerWins).toBeDisabled();

  // Reaching the minimum (0,20 €) unlocks 5c and 10c: 0,20 + 0,05 + 0,10 = 0,35
  await page.getByRole('button', { name: /^Imposta/ }).click();
  await expect(c5).toBeEnabled();
  await expect(c10).toBeEnabled();
  await expect(dealerWinsKey).toBeEnabled();
  await c5.click();
  await c10.click();
  await expect(page.getByTestId('bet-amount')).toHaveText('0,35 €');
  await expect(playerWins).toContainText('prende 0,35 €');

  // The challenger wins 0,35: 0,40 - 0,35 = 0,05 stays in the pot, below the ante
  await playerWins.click();
  await expect(pot(page)).toHaveText('0,05 €');
  // The bet is cleared: the small coins lock again and the minimum is now the whole pot
  await expect(c5).toBeDisabled();
  await expect(c10).toBeDisabled();
  await expect(playerWins).toContainText('almeno 0,05 €');
});

test('5 € and 10 € banknotes: bet buttons, paper on the plate, big payouts', async ({ page }) => {
  await allowBanco(page);
  await startGame(page, { ante: '5,00' });      // 2 players: two 5 € notes are thrown in, pot 10,00 €
  await expect(pot(page)).toHaveText('10,00 €');
  await waitForPlateIdle(page);

  // Note previews are landscape images and painted (not blank)
  const noteImg = page.getByRole('button', { name: 'Aggiungi 5,00 €' }).locator('img');
  const box = await noteImg.evaluate((img: HTMLImageElement) => ({ w: img.naturalWidth, h: img.naturalHeight, cw: img.clientWidth, ch: img.clientHeight }));
  expect(box.w).toBeGreaterThan(0);
  expect(box.w).toBeGreaterThan(box.h);
  expect(box.cw).toBeGreaterThan(box.ch);
  // A banknote is drawn flat on the plate: its painted run is wider than any coin (≤ ~47 px at a 300 px plate)
  expect(await longestPaintedRun(page)).toBeGreaterThan(60);

  const b10 = page.getByRole('button', { name: 'Aggiungi 10,00 €' });
  const b5 = page.getByRole('button', { name: 'Aggiungi 5,00 €' });
  await expect(b5).toBeEnabled();
  await expect(b10).toBeEnabled();
  await b5.click();
  await expect(b10).toBeDisabled();            // 5 + 10 > 10 in the pot
  await expect(page.getByTestId('bet-amount')).toHaveText('5,00 €');
  await expect(dealerWins(page)).toContainText('5,00 € nel piatto');

  await dealerWins(page).click();
  await expect(pot(page)).toHaveText('15,00 €');
  await waitForPlateIdle(page);
  expect(await longestPaintedRun(page)).toBeGreaterThan(60);   // the 5 € note is still on the plate

  await undoBtn(page).click();
  await expect(pot(page)).toHaveText('10,00 €');
  await waitForPlateIdle(page);
  // The 5 € note bet is in the ledger; the plate shows the 10 € pot in notes
  expect(await longestPaintedRun(page)).toBeGreaterThan(60);
});

test('reduced-motion notice does not cover the menu and can be dismissed for good', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(APP);
  await expect(page.getByRole('heading', { name: 'Chi gioca' })).toBeVisible();
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
  await expect(pot(page)).toHaveText('0,40 €');

  const notice = page.getByText(/Il sistema chiede animazioni ridotte/);
  await expect(notice).toBeVisible();
  // The menu opens over the notice: "Storico" is clickable
  await fromMenu(page, 'Storico');
  const history = page.getByRole('dialog', { name: 'Storico' });
  await expect(history).toBeVisible();
  await history.getByRole('button', { name: 'Chiudi lo storico' }).click();

  await page.getByRole('button', { name: 'Va bene così' }).click();
  await expect(notice).toBeHidden();
  // The choice survives a reload (resume the saved game: the notice stays away)
  await page.reload();
  await expect(page.getByText(/Ultima mossa: Tutti pagano l'imposta/)).toBeVisible();
  await page.getByRole('button', { name: 'Riprendi' }).click();
  await expect(pot(page)).toHaveText('0,40 €');
  await expect(notice).toBeHidden();
});

test('setup: reorder with the arrows and pick the ante from the presets', async ({ page }) => {
  await openSetup(page);
  await addPlayer(page, 'Carla');
  await page.getByRole('button', { name: 'Riordina' }).click();
  // Giocatore 1, Giocatore 2, Carla → Carla first (first dealer)
  await page.getByRole('button', { name: 'Sposta su Carla' }).click();
  await page.getByRole('button', { name: 'Sposta su Carla' }).click();
  await expect(page.getByRole('button', { name: 'Sposta su Carla' })).toBeDisabled();
  await page.getByRole('button', { name: '1,00 €' }).click();
  await expect(page.getByRole('button', { name: '1,00 €' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await expect(page.getByRole('button', { name: 'Raccogli le imposte · 3,00 €' })).toBeVisible();
  await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
  // Carla is the dealer and has the first seat; Giocatore 1 is the challenger
  await expect(page.getByTestId('seat').first()).toContainText('Carla');
  await expect(page.getByTestId('seat').first()).toContainText('mazziere');
  await expect(page.getByRole('button', { name: 'Giocatore 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('on a short screen, scrolling the page keeps the coins on the plate', async ({ page }) => {
  // Short enough that even the smallest table does not fit and the page scrolls
  await page.setViewportSize({ width: 375, height: 480 });
  await startGame(page, { players: ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena', 'Fabio'] });
  await waitForPlateIdle(page);
  const before = await plateAndCoins(page);
  expect(before.scrollHeight).toBeGreaterThan(before.innerHeight);
  expect(before.coinCy).not.toBeNull();
  const offset = before.coinCy! - before.plateCy;

  // Scroll as far as possible while the plate stays fully on screen
  const plateTop = await page.evaluate(() => document.querySelector('[style*="aspect-ratio"]')!.getBoundingClientRect().top);
  const target = Math.max(20, Math.min(80, Math.floor(plateTop - 4), before.scrollHeight - before.innerHeight));
  await page.evaluate((y) => window.scrollTo(0, y), target);
  await expect.poll(async () => (await plateAndCoins(page)).scrollY).toBe(target);

  // The painted coins moved with the plate: their offset from its centre is unchanged
  await expect.poll(async () => {
    const m = await plateAndCoins(page);
    return m.coinCy === null ? Infinity : Math.abs((m.coinCy - m.plateCy) - offset);
  }, { timeout: 3_000 }).toBeLessThan(2);
});

test('fits phones (portrait and landscape), tablets and desktops without hidden players', async ({ page }) => {
  await startGame(page, { players: ['Anna', 'Bruno'] });   // 4 players
  for (const [width, height] of [[375, 667], [667, 375], [844, 390], [768, 1024], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const m = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('[data-testid="seat"]')).map((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, width: r.width };
      });
      const pot = document.querySelector('[data-testid="pot-total"]')!.getBoundingClientRect();
      return {
        innerW: innerWidth, innerH: innerHeight, clientW: document.documentElement.clientWidth,
        scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
        cards, potRight: pot.right, potBottom: pot.bottom,
      };
    });
    expect(m.scrollW, `${width}x${height} horizontal overflow`).toBeLessThanOrEqual(m.clientW);
    expect(m.scrollH, `${width}x${height} vertical overflow`).toBeLessThanOrEqual(m.innerH + 1);
    expect(m.cards).toHaveLength(4);
    for (const c of m.cards) {
      expect(c.width, `${width}x${height} seat width`).toBeGreaterThan(55);
      expect(c.left, `${width}x${height} card left`).toBeGreaterThanOrEqual(0);
      expect(c.right, `${width}x${height} card right`).toBeLessThanOrEqual(m.innerW + 0.5);
    }
    expect(m.potRight).toBeLessThanOrEqual(m.innerW);
    expect(m.potBottom).toBeLessThanOrEqual(m.innerH);
  }
});

for (const extra of [['Anna', 'Bruno', 'Carla'], ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena', 'Fabio']]) {
  test(`${extra.length + 2} players: the hand buttons stay on screen for the whole giro`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await startGame(page, { players: extra });
    const seats = page.getByRole('group', { name: 'Chi gioca' });
    const checkFits = async (when: string) => {
      // iPhone SE, iPhone 14 with and without Safari's bars, a small Android, a phone turned landscape
      for (const [width, height] of [[375, 667], [375, 812], [390, 664], [390, 745], [360, 740], [844, 390]] as const) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(100);
        const m = await page.evaluate(() => {
          const last = Array.from(document.querySelectorAll('button')).find((b) => b.textContent!.includes('Chiudi banco'))!;
          return { bottom: last.getBoundingClientRect().bottom + scrollY, h: innerHeight, scrollW: document.documentElement.scrollWidth, w: document.documentElement.clientWidth };
        });
        expect(m.bottom, `${when}, ${width}x${height}`).toBeLessThanOrEqual(m.h);
        expect(m.scrollW, `${when}, ${width}x${height} horizontal overflow`).toBeLessThanOrEqual(m.w);
        // The proposed challenger is in view, and no seat covers another
        await expect(seats.locator('[aria-pressed="true"]')).toBeInViewport({ ratio: 1 });
        await expect.poll(() => coveredSeats(page), { message: `${when}, ${width}x${height} seats` }).toBe(0);
      }
      await page.setViewportSize({ width: 375, height: 812 });
    };
    await checkFits('start of the giro');

    // Two hands in table order: who has played cannot be picked again (the seat says so)
    for (const name of ['Giocatore 2', 'Anna']) {
      await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
      await dealerWins(page).click();
      await expect(seats.getByRole('button', { name, exact: true })).toBeDisabled();
    }
    await checkFits('after two hands');

    // The last one at the table can be picked
    await seats.getByRole('button', { name: extra[extra.length - 1], exact: true }).click();
    await checkFits('last player picked');
  });
}

test('players join and leave when the bank passes', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await startGame(page, { players: ['Anna'] });          // Giocatore 1, Giocatore 2, Anna: imposta 0,20
  await page.getByRole('button', { name: 'Chiudi banco e passa il mazzo' }).click();
  await expect(page.getByRole('button', { name: 'Raccogli le imposte · 0,60 €' })).toBeVisible();

  await page.getByRole('button', { name: 'Chi entra, chi esce?' }).click();
  const panel = page.getByRole('dialog', { name: 'Chi entra, chi esce?' });
  await panel.getByLabel('Nome di chi entra').fill('Dario');
  await panel.getByRole('button', { name: 'Aggiungi' }).click();
  await expect(panel.getByRole('button', { name: 'Esce Dario' })).toBeVisible();
  await panel.getByRole('button', { name: 'Esce Anna' }).click();
  await expect(panel.getByRole('button', { name: 'Rientra Anna' })).toBeVisible();
  // A duplicate name is refused with a message
  await panel.getByLabel('Nome di chi entra').fill('dario');
  await panel.getByRole('button', { name: 'Aggiungi' }).click();
  await expect(panel.getByRole('alert')).toBeVisible();
  await panel.getByRole('button', { name: 'Fatto' }).click();
  await expect(panel).toBeHidden();

  const cards = page.getByTestId('seat');
  const seating = page.locator('[role="group"][aria-label="Chi gioca"], [role="group"][aria-label="Giocatori"]');
  await expect(page.getByRole('button', { name: 'Raccogli le imposte · 0,60 €' })).toBeVisible();
  await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
  await expect(pot(page)).toHaveText('0,60 €');
  await expect(cards).toHaveCount(3);
  await expect(seating).toContainText('Dario');
  await expect(seating).not.toContainText('Anna');

  // Undo the collection, then the last seat change (Anna leaving): Anna is back at the table
  await undoBtn(page).click();
  await undoBtn(page).click();
  await expect(page.getByRole('button', { name: 'Chi entra, chi esce?' })).toBeVisible();
  await expect(cards).toHaveCount(4);
  await expect(seating).toContainText('Anna');

  // Make Anna leave again: the end-of-night summary marks her
  await page.getByRole('button', { name: 'Chi entra, chi esce?' }).click();
  await panel.getByRole('button', { name: 'Esce Anna' }).click();
  await panel.getByRole('button', { name: 'Fatto' }).click();
  await fromMenu(page, 'Chiudi la serata');
  const summary = page.getByRole('dialog', { name: 'Riepilogo della serata' });
  await expect(summary).toContainText('uscito');
  await summary.getByRole('button', { name: /Copia riepilogo/ }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/Anna .*\(uscito\)/);
});

test('house rules: «Banco!» at the first giro and the giro limit hint', async ({ page }) => {
  await openSetup(page);
  const tutto = page.getByRole('switch', { name: 'Chiamare «banco» al primo giro' });
  if ((await tutto.getAttribute('aria-checked')) !== 'true') await tutto.click();
  await expect(tutto).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: '1', exact: true }).click();
  await expect(page.getByRole('button', { name: '1', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
  await expect(page.getByRole('button', { name: /^Banco!/ })).toBeEnabled();
  await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await dealerWins(page).click();
  await expect(page.getByRole('button', { name: 'Chiudi banco e passa il mazzo 1° giro finito' })).toBeVisible();
});

test('past the giro limit the big "Chiudi banco" button is on screen on a short phone', async ({ page }) => {
  await openSetup(page);
  for (const name of ['Anna', 'Bruno', 'Carla']) {
    await addPlayer(page, name);
  }
  await page.getByRole('button', { name: '1', exact: true }).click();
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
  for (const name of ['Giocatore 2', 'Anna', 'Bruno', 'Carla']) {
    await expect(challengerWins(page)).toContainText(`Vince ${name}`);
    await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
    await dealerWins(page).click();
  }
  const close = page.getByRole('button', { name: /Chiudi banco e passa il mazzo.*1° giro finito/ });
  for (const [width, height] of [[375, 667], [390, 664], [375, 812]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    const bottom = await close.evaluate((el) => el.getBoundingClientRect().bottom + scrollY);
    expect(bottom, `${width}x${height}`).toBeLessThanOrEqual(height);
  }
});

for (const system of ['no-preference', 'reduce'] as const) {
  test(`the animations switch starts from the system (${system}) and then keeps the choice`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: system });
    await page.goto('/7-e-Mezzo/');
    await page.getByRole('button', { name: 'Inizia Partita' }).click();
    const toggle = page.getByRole('switch', { name: 'Animazioni' });
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await menu.click();
    const on = system === 'no-preference';
    await expect(toggle).toHaveAttribute('aria-checked', String(on));
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', String(!on));
    await expect(page.getByText('Il sistema chiede animazioni ridotte')).toHaveCount(0);
    // The choice wins over the system, also after a reload
    await page.emulateMedia({ reducedMotion: on ? 'no-preference' : 'reduce' });
    await page.reload();
    await page.getByRole('button', { name: 'Riprendi' }).click();
    await menu.click();
    await expect(toggle).toHaveAttribute('aria-checked', String(!on));
    await page.keyboard.press('Escape');
    // Turned off, the coins are in the plate at once; turned on, they fly there
    await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
    await page.waitForTimeout(120);
    const inPlate = await page.evaluate(() => {
      const c = document.querySelector('canvas')!, k = c.width / innerWidth, b = document.querySelector('[style*="aspect-ratio"]')!.getBoundingClientRect();
      return c.getContext('2d')!.getImageData(b.left * k, b.top * k, b.width * k, b.height * .85 * k).data.some((v, i) => i % 4 === 3 && v > 200);
    });
    expect(inPlate).toBe(on);
  });
}

// Which buttons (and seats) lie under an element, by name
const coveredBy = (page: Page, selector: string, text: string) => page.evaluate(([selector, text]) => {
  const over = [...document.querySelectorAll(selector)].find((el) => el.textContent!.includes(text))!.getBoundingClientRect();
  return [...document.querySelectorAll('button, [data-testid="pot-total"]')].filter((b) => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && r.left < over.right - .5 && over.left < r.right - .5 && r.top < over.bottom - .5 && over.top < r.bottom - .5;
  }).map((b) => b.textContent!.trim() || b.getAttribute('aria-label'));
}, [selector, text] as const);

for (const [width, height] of [[360, 590], [375, 667], [390, 780], [667, 375], [1024, 768]] as const) {
  test(`the undo message covers no button, no seat and not the pot (${width} x ${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await startGame(page, { players: ['Anna', 'Bruno', 'Carla'] });
    const message = page.getByRole('status').filter({ hasText: 'Annullato:' });
    await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
    await challengerWins(page).click();
    await page.getByRole('button', { name: /^Annulla/ }).click();
    await expect(message).toBeInViewport({ ratio: 1 });
    expect(await coveredBy(page, '[role="status"]', 'Annullato:')).toEqual([]);
    // Undoing the antes goes back between two rounds, where there are no betting keys
    await page.getByRole('button', { name: /^Annulla/ }).click();
    await expect(message).toContainText("l'imposta");
    await expect(message).toBeInViewport({ ratio: 1 });
    expect(await coveredBy(page, '[role="status"]', 'Annullato:')).toEqual([]);
  });
}

test('the two outcomes of a hand have the same weight', async ({ page }) => {
  await startGame(page);
  await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  const looks = await page.getByTestId(/-wins$/).evaluateAll((buttons) => buttons.map((b) => {
    const s = getComputedStyle(b), { width, height } = b.getBoundingClientRect();
    return { background: s.backgroundColor, color: s.color, shadow: s.boxShadow, opacity: s.opacity, width, height };
  }));
  expect(looks).toHaveLength(2);
  expect(looks[0]).toEqual(looks[1]);
});

test('the "Chiudi banco" link is easy to tap, and its area is its own', async ({ page }) => {
  await startGame(page, { players: ['Anna', 'Bruno'] });
  for (const [width, height] of [[360, 590], [390, 780], [667, 375], [1024, 768]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const link = page.getByRole('button', { name: 'Chiudi banco e passa il mazzo' });
    const box = (await link.boundingBox())!;
    expect(box.height, `${width}x${height}`).toBeGreaterThanOrEqual(44);
    expect(box.y + box.height, `${width}x${height}`).toBeLessThanOrEqual(height);
    expect(await coveredBy(page, 'button', 'Chiudi banco'), `${width}x${height}`).toEqual(['Chiudi banco e passa il mazzo']);
  }
});

test('balances on the seats are readable and whole, also with twelve players', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  const names = ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena', 'Fabio', 'Gina', 'Hugo', 'Ivo', 'Lia'];
  await startGame(page, { players: names, ante: '12,50' });
  const read = () => page.locator('[data-testid="seat-balance"]').evaluateAll((all) => all.map((el) => {
    const seat = el.parentElement!.getBoundingClientRect(), text = el.getBoundingClientRect(), name = el.parentElement!.querySelector('.font-display')!.getBoundingClientRect();
    return { size: parseFloat(getComputedStyle(el).fontSize), cut: el.scrollWidth > el.clientWidth, spills: text.bottom > seat.bottom + .5 || name.top < seat.top - .5 };
  }));
  for (const [width, height] of [[360, 590], [390, 780], [667, 375]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const seats = await read();
    expect(seats).toHaveLength(12);
    for (const s of seats) expect(s, `${width}x${height}`).toMatchObject({ cut: false, spills: false });
  }
  // At a table of five, on a phone (without the names of before)
  await page.evaluate(() => { for (const key of ['7-e-mezzo:partita', '7-e-mezzo:impostazioni']) localStorage.removeItem(key); });
  await startGame(page, { players: ['Anna', 'Bruno', 'Carla'], ante: '0,20' });
  for (const [width, height, size] of [[360, 590, 13], [375, 667, 14], [390, 780, 14], [667, 375, 14]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    for (const s of await read()) {
      expect(s, `${width}x${height}`).toMatchObject({ cut: false, spills: false });
      expect(s.size, `${width}x${height}`).toBeGreaterThanOrEqual(size);
    }
  }
});

for (const [width, height] of [[340, 740], [350, 740], [360, 740], [375, 740], [390, 740], [667, 375], [740, 360], [844, 390]]) {
  test(`the quick amounts of the bet stay on one row (${width} x ${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSetup(page);
    await page.getByRole('button', { name: 'Inizia partita' }).click();
    await page.getByRole('button', { name: /Raccogli le imposte/ }).click();
    const rows = await Promise.all([/^Imposta/, /^Banco − 0,20 €/, /^Banco!/].map(async name => {
      const box = (await page.getByRole('button', { name }).boundingBox())!;
      expect(box.width, String(name)).toBeGreaterThanOrEqual(44);
      return Math.round(box.y);
    }));
    expect(new Set(rows).size).toBe(1);
  });
}

test('at the first giro no way of betting takes the whole pot', async ({ page }) => {
  await startGame(page, { players: ['Anna', 'Bruno'], ante: '0.20' });
  await expect(pot(page)).toHaveText('0,80 €');
  const coin = (amount: string) => page.getByRole('button', { name: `Aggiungi ${amount} €`, exact: true });
  const wins = dealerWins(page);
  await coin('0,50').click();
  await expect(coin('0,20')).toBeDisabled();
  await coin('0,10').click();
  await expect(coin('0,05')).toBeDisabled();
  await expect(wins).toBeEnabled();
  await page.getByRole('button', { name: 'Azzera la puntata' }).click();
  await expect(wins).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Banco!/ })).toBeDisabled();
  await page.getByRole('button', { name: /^Banco − 0,20 €/ }).click();
  await expect(page.getByTestId('bet-amount')).toHaveText('0,60 €');
  for (const c of ['0,05', '0,10', '0,20']) await expect(coin(c)).toBeDisabled();
  await expect(wins).toBeEnabled();
});

test('the whole pot is announced by a fanfare, once, unless the sounds are off', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { brass: number };
    w.brass = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      if (this.type === 'sawtooth') w.brass++;
      start.call(this, when);
    };
  });
  const brass = () => page.evaluate(() => (window as unknown as { brass: number }).brass);
  await allowBanco(page);
  await startGame(page);
  await page.getByRole('button', { name: /^Imposta/ }).click();
  await page.waitForTimeout(300);
  expect(await brass()).toBe(0);
  await page.getByRole('button', { name: /^Banco!/ }).click();
  await expect.poll(brass).toBeGreaterThan(0);
  const once = await brass();
  await page.getByRole('button', { name: /^Banco!/ }).click();
  await page.waitForTimeout(300);
  expect(await brass()).toBe(once);

  await page.getByRole('button', { name: 'Azzera la puntata' }).click();
  await fromMenu(page, 'Classifica'); // the evening so far, without leaving it
  await expect(page.getByRole('dialog', { name: 'Classifica' })).toContainText('Giocatore 1');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('switch', { name: 'Suoni' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Banco!/ }).click();
  await page.waitForTimeout(300);
  expect(await brass()).toBe(once);
});
