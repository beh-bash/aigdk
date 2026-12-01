import { readFile } from 'node:fs/promises';
import tailwindcss from '@tailwindcss/vite';
import { gameMedia } from '@aigdk/devkit/media-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  build: { license: { fileName: 'third-party-licenses.md' } },
  plugins: [gameMedia(), react(), tailwindcss(), {
    name: 'signal-room-license-notices',
    apply: 'build',
    async generateBundle() {
      const [codeLicense, mediaLicense] = await Promise.all([
        readFile(new URL('../../LICENSE', import.meta.url), 'utf8'),
        readFile(new URL('./media-license.md', import.meta.url), 'utf8'),
      ]);
      this.emitFile({ type: 'asset', fileName: 'LICENSE', source: codeLicense });
      this.emitFile({ type: 'asset', fileName: 'media-license.md', source: mediaLicense });
    },
  }],
  server: { strictPort: true },
});
