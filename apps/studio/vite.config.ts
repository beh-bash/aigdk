import { fileURLToPath } from 'node:url';
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { studioWorkspace } from './server/workspace.ts';
import { studioHost, studioPort } from './server/address.ts';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const studio = fileURLToPath(new URL('./', import.meta.url));
const modules = fileURLToPath(new URL('../../node_modules/', import.meta.url));

export default defineConfig({
  publicDir: false,
  plugins: [react(), tailwind(), studioWorkspace(repository)],
  optimizeDeps: {
    include: ['@hugeicons/react', '@hugeicons/core-free-icons', 'react-icons/tb', 'react-icons/pi', 'react-icons/ri'],
  },
  server: {
    host: studioHost,
    port: studioPort,
    strictPort: true,
    cors: false,
    fs: { allow: [studio, modules] },
  },
});
