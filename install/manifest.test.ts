import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pub = (name: string) => new URL(`../public/${name}`, import.meta.url);
const manifest = JSON.parse(readFileSync(pub('manifest.webmanifest'), 'utf8'));
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
/** Width and height, from the header of a PNG */
const size = (name: string) => {
  const png = readFileSync(pub(name));
  expect(png.toString('latin1', 1, 4)).toBe('PNG');
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
};

describe('the manifest', () => {
  it('opens the app full screen, wherever the site is served', () => {
    expect(manifest).toMatchObject({ name: '7 e Mezzo', short_name: '7 e Mezzo', lang: 'it', display: 'standalone', start_url: './', scope: './' });
    // An id is read against the domain, not the folder: a relative one would claim the whole domain
    expect(manifest.id).toBeUndefined();
  });

  it('has the icons it declares, one of them maskable', () => {
    for (const icon of manifest.icons) {
      expect(icon.src).not.toMatch(/^\//);
      expect(size(icon.src)).toBe(icon.sizes);
    }
    const of = (purpose: string) => manifest.icons.filter((i: { purpose: string }) => i.purpose === purpose).map((i: { sizes: string }) => i.sizes);
    expect(of('any')).toEqual(['192x192', '512x512']);
    expect(of('maskable')).toEqual(['512x512']);
  });

  it('is linked from the page, with the icon for iPhones', () => {
    expect(html).toContain('<link rel="manifest" href="%BASE_URL%manifest.webmanifest">');
    expect(html).toContain('<link rel="apple-touch-icon" href="%BASE_URL%icons/apple-touch-icon.png">');
    expect(size('icons/apple-touch-icon.png')).toBe('180x180');
  });
});
