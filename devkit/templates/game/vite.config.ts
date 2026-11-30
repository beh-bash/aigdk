import tailwindcss from '@tailwindcss/vite';
import { gameMedia } from '@aigdk/devkit/media-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [gameMedia(), react(), tailwindcss()],
  server: { strictPort: true },
});
