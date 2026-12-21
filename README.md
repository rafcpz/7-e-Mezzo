<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# 7 e Mezzo – Gestore Piatto

View the original app in AI Studio: https://ai.studio/apps/drive/10C33PORUxs_Z1vxlqGxmlzXyDFq_hiPo

## Run locally

**Prerequisites:** Node.js 22.12+ (or 24/26)

1. Install dependencies: `npm ci`
2. Start the dev server: `npm run dev`
3. Production build: `npm run build` (output in `dist/`)
4. Unit tests: `npm test` (Vitest)
5. Browser tests: `npm run test:e2e` (Playwright; once run `npx playwright install chromium`, or set `PLAYWRIGHT_CHANNEL=chrome` to use the system Chrome)

## Deploy

Every push to `main` builds the app and publishes it to GitHub Pages through
`.github/workflows/deploy.yml`. In the repository's **Settings → Pages**, the
**Source** must be set to **GitHub Actions**.

The app is served under `/7-e-Mezzo/` (`base` in `vite.config.ts`): change it
there if the repository is renamed or moved to a custom domain.

The app is a static site: never put API keys in the build, since anything
bundled is readable by every visitor.
