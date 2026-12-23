import { test, expect, type Page } from '@playwright/test';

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
  await expect(page.getByText('Configurazione Tavolo')).toBeVisible();
}

async function startGame(page: Page, opts: { ante?: string; players?: string[] } = {}) {
  await openSetup(page);
  for (const name of opts.players ?? []) {
    await page.getByPlaceholder('Nome nuovo giocatore...').fill(name);
    await page.getByRole('button', { name: 'Aggiungi giocatore' }).click();
  }
  if (opts.ante) await page.getByLabel('Imposta in euro').fill(opts.ante);
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await expect(page.getByRole('button', { name: /Raccogli le puntate/ })).toBeVisible();
  await page.getByRole('button', { name: /Raccogli le puntate/ }).click();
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
const exitBtn = (page: Page) => page.getByRole('button', { name: 'Esci dalla partita' });

test('ante, a hand, undo, history and the end-of-night summary', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await startGame(page);
  await expect(pot(page)).toHaveText('0,40 €');
  // "Tutto" is off during the dealer's first giro
  await expect(page.getByRole('button', { name: 'Tutto', exact: true })).toBeDisabled();

  await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await expect(page.getByRole('button', { name: /^Puntata 0,20 €/ })).toBeVisible();
  await page.getByRole('button', { name: /Vince il banco/ }).click();
  await expect(pot(page)).toHaveText('0,60 €');
  // everyone has played: the next giro starts and "Tutto" is available
  await expect(page.getByRole('button', { name: 'Tutto', exact: true })).toBeEnabled();

  // History shows every move with the pot after it
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Storico' }).click();
  const history = page.getByRole('dialog', { name: 'Storico' });
  await expect(history).toContainText("Tutti pagano l'imposta (0,20 €)");
  await expect(history).toContainText('Piatto 0,60 €');
  await expect(history).toContainText('Piatto 0,40 €');
  await history.getByRole('button', { name: 'Chiudi lo storico' }).click();

  await undoBtn(page).click();
  await expect(pot(page)).toHaveText('0,40 €');
  // the toast: the screen's other status region (the proposals') is always there, empty
  await expect(page.getByRole('status').filter({ hasText: 'Annullato:' })).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Storico' }).click();
  await expect(history).not.toContainText('perde. Paga al piatto');
  await history.getByRole('button', { name: 'Chiudi lo storico' }).click();

  await exitBtn(page).click();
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
  expect(copied).toContain('Giri da mazziere: Giocatore 1 1, Giocatore 2 0');

  await summary.getByRole('button', { name: 'Annulla' }).click();
  await expect(summary).toBeHidden();
});

test('the menu closes on Escape and on a tap outside it', async ({ page }) => {
  await startGame(page);
  const menu = page.getByRole('menu');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(menu).toBeVisible();
  await page.mouse.click(20, 300);            // empty felt, far from the menu
  await expect(menu).toBeHidden();
});

test('5 and 10 cent coins unlock once the bet reaches the minimum', async ({ page }) => {
  await startGame(page);                       // ante 0,20, pot 0,40
  const c5 = page.getByRole('button', { name: 'Aggiungi 0,05 €' });
  const c10 = page.getByRole('button', { name: 'Aggiungi 0,10 €' });
  const dealerWins = page.getByRole('button', { name: /Vince il banco/ });
  const playerWins = page.getByRole('button', { name: /Vince Giocatore 2/ });
  const hint = page.getByText(/Punta almeno/);
  await expect(c5).toBeDisabled();
  await expect(c10).toBeDisabled();
  await expect(hint).toContainText('Punta almeno 0,20 €');
  await expect(dealerWins).toBeDisabled();
  await expect(playerWins).toBeDisabled();

  // A typed bet below the minimum does not enable playing or the small coins
  await page.getByRole('button', { name: 'Altro' }).click();
  await page.getByLabel('Puntata in euro').fill('0,10');
  await expect(dealerWins).toBeDisabled();
  await expect(playerWins).toBeDisabled();
  await expect(c5).toBeDisabled();
  await expect(hint).toContainText('Punta almeno 0,20 €');

  // Reaching the minimum (0,20 €) unlocks 5c and 10c: 0,20 + 0,05 + 0,10 = 0,35
  await page.getByRole('button', { name: 'Imposta', exact: true }).click();
  await expect(c5).toBeEnabled();
  await expect(c10).toBeEnabled();
  await expect(hint).toBeHidden();
  await expect(dealerWins).toBeEnabled();
  await c5.click();
  await c10.click();
  await expect(page.getByRole('button', { name: /^Puntata 0,35 €/ })).toBeVisible();
  await expect(page.getByText('20c + 10c + 5c', { exact: true })).toBeVisible();
  await expect(playerWins).toContainText('−0,35 € dal piatto');

  // The challenger wins 0,35: 0,40 - 0,35 = 0,05 stays in the pot, below the ante
  await playerWins.click();
  await expect(pot(page)).toHaveText('0,05 €');
  // The bet is cleared: the small coins lock again and the minimum is now the whole pot
  await expect(c5).toBeDisabled();
  await expect(c10).toBeDisabled();
  await expect(hint).toContainText('Punta almeno 0,05 €');
});

test('5 € and 10 € banknotes: bet buttons, paper on the plate, big payouts', async ({ page }) => {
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
  await expect(page.getByRole('button', { name: /^Puntata 5,00 €/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Vince il banco/ })).toContainText('+5,00 € nel piatto');

  await page.getByRole('button', { name: /Vince il banco/ }).click();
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
  await expect(page.getByText('Configurazione Tavolo')).toBeVisible();
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await page.getByRole('button', { name: /Raccogli le puntate/ }).click();
  await expect(pot(page)).toHaveText('0,40 €');

  const notice = page.getByText(/Il sistema chiede animazioni ridotte/);
  await expect(notice).toBeVisible();
  // The menu opens over the notice: "Storico" is clickable
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Storico' }).click();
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
  await page.getByPlaceholder('Nome nuovo giocatore...').fill('Carla');
  await page.getByRole('button', { name: 'Aggiungi giocatore' }).click();
  // Giocatore 1, Giocatore 2, Carla → Carla first (first dealer)
  await page.getByRole('button', { name: 'Sposta su Carla' }).click();
  await page.getByRole('button', { name: 'Sposta su Carla' }).click();
  await expect(page.getByRole('button', { name: 'Sposta su Carla' })).toBeDisabled();
  await page.getByRole('button', { name: '1,00 €' }).click();
  await expect(page.getByLabel('Imposta in euro')).toHaveValue('1,00');
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await expect(page.getByRole('button', { name: /Raccogli le puntate \(3,00 €\)/ })).toBeVisible();
  await page.getByRole('button', { name: /Raccogli le puntate/ }).click();
  // Carla is the dealer (🃏) and has the first seat; Giocatore 1 is the challenger
  await expect(page.getByTestId('seat').first()).toContainText('Carla');
  await expect(page.getByTestId('seat').first().getByLabel('Mazziere (banco)')).toBeVisible();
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

    // Two hands in table order: who has played cannot be picked again (the tick stays on the seat)
    for (const name of ['Giocatore 2', 'Anna']) {
      await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
      await page.getByRole('button', { name: /Vince il banco/ }).click();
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
  await expect(page.getByRole('button', { name: /Raccogli le puntate \(0,60 €\)/ })).toBeVisible();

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
  await expect(page.getByRole('button', { name: /Raccogli le puntate \(0,60 €\)/ })).toBeVisible();
  await page.getByRole('button', { name: /Raccogli le puntate/ }).click();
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
  await exitBtn(page).click();
  const summary = page.getByRole('dialog', { name: 'Riepilogo della serata' });
  await expect(summary).toContainText('uscito');
  await summary.getByRole('button', { name: /Copia riepilogo/ }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/Anna .*\(uscito\)/);
});

test('house rules: "Tutto" at the first giro and the giro limit hint', async ({ page }) => {
  await openSetup(page);
  const tutto = page.getByRole('switch');
  if ((await tutto.getAttribute('aria-checked')) !== 'true') await tutto.click();
  await expect(tutto).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: '1', exact: true }).click();
  await expect(page.getByRole('button', { name: '1', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await page.getByRole('button', { name: /Raccogli le puntate/ }).click();
  await expect(page.getByRole('button', { name: 'Tutto', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  await page.getByRole('button', { name: /Vince il banco/ }).click();
  await expect(page.getByRole('button', { name: 'Chiudi banco e passa il mazzo 1° giro finito' })).toBeVisible();
});

test('past the giro limit the big "Chiudi banco" button is on screen on a short phone', async ({ page }) => {
  await openSetup(page);
  for (const name of ['Anna', 'Bruno', 'Carla']) {
    await page.getByPlaceholder('Nome nuovo giocatore...').fill(name);
    await page.getByRole('button', { name: 'Aggiungi giocatore' }).click();
  }
  await page.getByRole('button', { name: '1', exact: true }).click();
  await page.getByRole('button', { name: 'Inizia Partita' }).click();
  await page.getByRole('button', { name: /Raccogli le puntate/ }).click();
  for (const name of ['Giocatore 2', 'Anna', 'Bruno', 'Carla']) {
    await expect(page.getByRole('button', { name: `Vince ${name}` })).toBeVisible();
    await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
    await page.getByRole('button', { name: /Vince il banco/ }).click();
  }
  const close = page.getByRole('button', { name: /Chiudi banco e passa il mazzo.*1° giro finito/ });
  for (const [width, height] of [[375, 667], [390, 664], [375, 812]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    const bottom = await close.evaluate((el) => el.getBoundingClientRect().bottom + scrollY);
    expect(bottom, `${width}x${height}`).toBeLessThanOrEqual(height);
  }
});

test('two players cannot have the same name', async ({ page }) => {
  await page.goto(APP);
  const taken = page.getByRole('alert').filter({ hasText: "C'è già un giocatore con questo nome." });

  await page.getByPlaceholder('Nome nuovo giocatore...').fill(' giocatore 1 ');
  await page.getByRole('button', { name: 'Aggiungi giocatore' }).click();
  await expect(taken).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Giocatori (2)' })).toBeVisible();

  // Typing again clears the message
  await page.getByPlaceholder('Nome nuovo giocatore...').fill('Anna');
  await expect(taken).toBeHidden();

  // Renaming onto another player's name is refused too, and the edit stays open
  await page.getByText('Giocatore 2', { exact: true }).click();
  const field = page.locator('.setup-players input[type="text"]').nth(1);
  await field.fill('GIOCATORE 1');
  await page.getByTitle('Salva').click();
  await expect(taken).toBeVisible();
  await expect(field).toBeVisible();

  // Keeping one's own name, in another case, is fine
  await field.fill('GIOCATORE 2');
  await page.getByTitle('Salva').click();
  await expect(taken).toBeHidden();
  await expect(page.getByText('GIOCATORE 2', { exact: true })).toBeVisible();
});

test('the gold frame of the name being edited is not cut off by the list', async ({ page }) => {
  await page.goto(APP);
  for (const name of ['Giocatore 1', 'Giocatore 2']) {
    await page.getByText(name, { exact: true }).click();
    const cut = await page.locator('.setup-players input[type="text"]').nth(1).evaluate((input) => {
      // The card cuts whatever is painted outside it
      const row = input.closest<HTMLElement>('[draggable]')!;
      // The frame fades in: measure it once it is all there
      row.getAnimations().forEach((animation) => animation.finish());
      const list = row.closest('.setup-card')!.getBoundingClientRect();
      const box = row.getBoundingClientRect();
      // How far the frame reaches outside the row: a shadow that is not inset adds its blur and spread
      const layers = getComputedStyle(row).boxShadow.split(/,(?![^(]*\))/);
      const reach = Math.max(0, ...layers
        .filter((layer) => !layer.includes('inset') && !/rgba\([^)]*, 0\)/.test(layer))
        .map((layer) => {
          const [, , blur = 0, spread = 0] = (layer.match(/-?[\d.]+px/g) ?? []).map(parseFloat);
          return blur + spread;
        }));
      const room = Math.min(box.left - list.left, box.top - list.top, list.right - box.right, list.bottom - box.bottom);
      return Math.max(0, reach - room);
    });
    expect(cut, `frame of ${name} cut off by ${cut}px`).toBe(0);
    await page.getByTitle('Salva').click();
  }
});

for (const system of ['no-preference', 'reduce'] as const) {
  test(`the animations switch starts from the system (${system}) and then keeps the choice`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: system });
    await page.goto('/7-e-Mezzo/');
    await page.getByRole('button', { name: 'Inizia Partita' }).click();
    const toggle = page.getByRole('menuitemcheckbox', { name: 'Animazioni' });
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
    await menu.click();
    // Turned off, the coins are in the plate at once; turned on, they fly there
    await page.getByRole('button', { name: /Raccogli le puntate/ }).click();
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
    await page.getByRole('button', { name: /Vince Giocatore 2/ }).click();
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

for (const [width, height] of [[360, 590], [375, 812], [667, 375]] as const) {
  test(`setup: every player is in the page and every control is big enough (${width} x ${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSetup(page);
    for (const name of ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena']) {
      await page.getByPlaceholder('Nome nuovo giocatore...').fill(name);
      await page.getByRole('button', { name: 'Aggiungi giocatore' }).click();
    }
    const check = () => page.evaluate(() => ({
      // A list that scrolls inside the page hides players and nothing says so
      scrolling: [...document.querySelectorAll('.setup-card, .setup-card *')].filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY)).length,
      small: [...document.querySelectorAll('.setup-card button')].map((b) => ({ name: b.getAttribute('aria-label') ?? b.getAttribute('title') ?? b.textContent, box: b.getBoundingClientRect() }))
        .filter(({ box }) => box.width < 44 || box.height < 44).map(({ name, box }) => `${name} ${box.width}x${box.height}`),
      cutNames: [...document.querySelectorAll('.setup-players .truncate')].filter((n) => n.scrollWidth > n.clientWidth).map((n) => n.textContent),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    expect(await check()).toEqual({ scrolling: 0, small: [], cutNames: [], overflow: 0 });
    // Also while a name is being changed
    await page.getByRole('button', { name: 'Modifica Giocatore 1' }).click();
    await expect(page.getByTitle('Salva')).toBeVisible();
    expect(await check()).toEqual({ scrolling: 0, small: [], cutNames: [], overflow: 0 });
  });
}

test('the two outcomes of a hand have the same weight', async ({ page }) => {
  await startGame(page);
  await page.getByRole('button', { name: 'Aggiungi 0,20 €' }).click();
  const looks = await page.locator('.outcome-btn').evaluateAll((buttons) => buttons.map((b) => {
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
  // At a table of five, on a phone
  await page.evaluate(() => localStorage.removeItem('7-e-mezzo:partita'));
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
