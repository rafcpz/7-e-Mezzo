import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { offline } from './offline/plugin.ts';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), offline()],
  base: '/7-e-Mezzo/',
  // The licence notices of what ends up in the bundle; those the packages do not carry are in public/licenze/altre.txt
  build: { license: { fileName: 'licenze/componenti.txt' } },
});
