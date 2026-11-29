import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { gameId } from '@aigdk/schemas';
import lockfile from 'proper-lockfile';
import type { Plugin, ViteDevServer } from 'vite';
import { localHost, studioPort } from './local-addresses.ts';
import { gameDirectory, validateGame } from './project.ts';

const defaultPort = 5180;
const healthPath = '/__aigdk/dev-session';

async function liveAddress(record: string): Promise<string | undefined> {
  const source = await readFile(record, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (!source) return;
  let session: { url?: unknown; token?: unknown } | null;
  try {
    session = JSON.parse(source);
  } catch (error) {
    if (error instanceof SyntaxError) return;
    throw error;
  }
  if (typeof session?.url !== 'string' || typeof session.token !== 'string') return;
  const address = URL.parse(session.url);
  if (!address || address.hostname !== localHost || !['http:', 'https:'].includes(address.protocol) ||
    address.username || address.password) return;

  try {
    const response = await fetch(new URL(healthPath, address), {
      signal: AbortSignal.timeout(750),
      redirect: 'manual',
    });
    if (response.ok && await response.text() === session.token) return address.href;
  } catch {
    // The owner may be starting or restarting. Keep waiting while its lock is held.
  }
}

function gameIdentity(token: string): Plugin {
  return {
    name: 'aigdk-game-dev-session',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.method !== 'GET' || request.url !== healthPath) {
          next();
          return;
        }
        response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(token);
      });
    },
  };
}

export async function startGameDev(repository: string, id: string, port?: number): Promise<string> {
  gameId.parse(id);
  if (port === studioPort) throw new Error(`Port ${studioPort} is reserved for AIGDK Studio.`);

  const cache = join(repository, 'ui-output', 'dev-servers');
  await mkdir(cache, { recursive: true });
  const record = join(cache, `${id}.json`);
  const deadline = Date.now() + 16000;
  while (Date.now() < deadline) {
    const release = await lockfile.lock(record, { realpath: false, stale: 10000 })
      .catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ELOCKED') return undefined;
        throw error;
      });
    if (release) return serveGame(repository, id, port, record, release);
    const existing = await liveAddress(record);
    if (existing) return existing;
    await setTimeout(400);
  }
  throw new Error(`The dev server for "${id}" has not reported a URL. Try again when startup completes.`);
}

async function serveGame(repository: string, id: string, port: number | undefined,
  record: string, release: () => Promise<void>): Promise<string> {
  let server: ViteDevServer | undefined;
  try {
    await validateGame(repository, id);
    const directory = await gameDirectory(repository, id);
    const { createServer } = await import('vite');
    const token = randomUUID();
    server = await createServer({
      root: directory,
      plugins: [gameIdentity(token)],
      server: { host: localHost, port: port ?? defaultPort, strictPort: port !== undefined },
    });
    await server.listen();
    const url = server.resolvedUrls?.local.find((address) => new URL(address).hostname === localHost);
    if (!url) throw new Error('Vite did not provide a loopback game URL.');
    await writeFile(record, JSON.stringify({ url, token }));
    // Keep ownership through Vite restarts. The lock expires if the process crashes.
    return url;
  } catch (error) {
    try {
      await server?.close();
    } finally {
      await release();
    }
    throw error;
  }
}
