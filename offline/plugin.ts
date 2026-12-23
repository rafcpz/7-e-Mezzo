// Writes the service worker into the build, with the list of everything the app is made of.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

export const swSource = (template: string, files: string[], version: string): string =>
  template.replace("'__VERSION__'", JSON.stringify(version)).replace("'__FILES__'", JSON.stringify(files));

const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => join(entry.parentPath, entry.name));

export function offline(): Plugin {
  let publicDir = '';
  return {
    name: '7-e-mezzo-offline',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const hash = createHash('sha256');
        const files = ['./'];
        for (const [name, item] of Object.entries(bundle).sort(([a], [b]) => (a < b ? -1 : 1))) {
          hash.update(name).update(item.type === 'chunk' ? item.code : item.source);
          if (name !== 'index.html') files.push(name);
        }
        for (const path of filesIn(publicDir).sort()) {
          const name = relative(publicDir, path).split(sep).join('/');
          hash.update(name).update(readFileSync(path));
          files.push(name);
        }
        const template = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
        hash.update(template);
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: swSource(template, files, hash.digest('hex').slice(0, 12)) });
      },
    },
  };
}
