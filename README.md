# 7 e Mezzo

Keeps the pot, the bets and everyone's balance while you play the Italian card game Sette e Mezzo.
Play with a real deck, or let the app deal, also alone against players run by the app. The
interface is in Italian.

**Play: <https://rafcpz.github.io/7-e-Mezzo/>** (after one visit it also opens without a network)

- One phone runs the table; the others can follow the game from a link, see their balance and
  propose their bet.
- It is a pastime among friends, not a gambling service: the app only keeps count, takes and pays no
  money, and has no prizes, purchases or ads.
- Without sharing, names and balances stay on the phone. Shared games go through Google Firebase:
  see «Privacy e licenze» in the app.

## Run locally

**Prerequisites:** Node.js 22.12+ (or 24/26)

1. Install dependencies: `npm ci`
2. Start the dev server: `npm run dev`
3. Production build: `npm run build` (output in `dist/`)
4. Unit tests: `npm test` (Vitest)
5. Browser tests: `npm run test:e2e` (Playwright; once run `npx playwright install chromium`, or set
   `PLAYWRIGHT_CHANNEL=chrome` to use the system Chrome)
6. Database rules: `npm run test:rules` (Firebase emulators; needs JDK 25+)

## Deploy

Every push to `main` builds the app and publishes it to GitHub Pages through
`.github/workflows/deploy.yml`. In the repository's **Settings → Pages**, the
**Source** must be set to **GitHub Actions**.

The app is served under `/7-e-Mezzo/` (`base` in `vite.config.ts`): change it
there if the repository is renamed or moved to a custom domain.

The app is a static site: never put secrets in the build, since anything bundled is readable by
every visitor. Sharing needs a Firebase project: see `firebase/SETUP.md`.

If you publish a copy of your own, put your name and address in `legal.ts` and check that the
privacy page (`components/PrivacyPage.tsx`) is true for your Firebase project.

## Licences

No licence has been chosen for this code, so all rights are reserved. The libraries and fonts it uses
keep their own licences: the build writes them to `licenze/componenti.txt`, and those the packages do
not carry are in `public/licenze/altre.txt`.
