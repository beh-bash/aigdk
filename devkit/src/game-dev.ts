import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { gameId } from '@aigdk/schemas';
import lockfile from 'proper-lockfile';
import type { Plugin, ViteDevServer } from 'vite';
import { localHost, studioPort } from './local-addresses.ts';
import { gameDirectory, validateGame } from './project.ts';

const healthPath = '/__aigdk/dev-session';

async function liveSession(record: string): Promise<{ url: string; stopToken?: string } | undefined> {
  const source = await readFile(record, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (!source) return;
  let session: { url?: unknown; token?: unknown; stopToken?: unknown } | null;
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
    if (response.ok && await response.text() === session.token) return {
      url: address.href, ...(typeof session.stopToken === 'string' ? { stopToken: session.stopToken } : {}),
    };
  } catch {
    // The owner may be starting or restarting. Keep waiting while its lock is held.
  }
}

function gameIdentity(token: string, stopToken: string, close: () => Promise<void>): Plugin {
  return {
    name: 'aigdk-game-dev-session',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url === `${healthPath}/stop` && request.method === 'POST') {
          if (request.headers.origin || request.headers.authorization !== `Bearer ${stopToken}`) {
            response.writeHead(403).end();
            return;
          }
          response.writeHead(202).end();
          setImmediate(() => void close().catch(() => undefined));
          return;
        }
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
  if (port === studioPort) throw new Error(`Port ${studioPort} is reserved for AI GDK Studio.`);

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
    const existing = await liveSession(record);
    if (existing) return existing.url;
    await setTimeout(400);
  }
  throw new Error(`The dev server for "${id}" has not reported a URL. Try again when startup completes.`);
}

export async function stopGameDev(repository: string, id: string): Promise<void> {
  gameId.parse(id);
  const record = join(repository, 'ui-output', 'dev-servers', `${id}.json`);
  const session = await liveSession(record);
  if (!session) return;
  if (!session.stopToken) throw new Error('This playtest belongs to an older session. Stop its terminal once, then restart Playtest.');
  const response = await fetch(new URL(`${healthPath}/stop`, session.url), {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(1500),
    headers: { Authorization: `Bearer ${session.stopToken}` },
  });
  if (response.status !== 202) throw new Error('The game server refused to stop.');
  for (let attempt = 0; attempt < 35; attempt++) {
    const current = await liveSession(record);
    if (!current || current.stopToken !== session.stopToken) return;
    await setTimeout(100);
  }
  throw new Error('The game server is still stopping.');
}

async function serveGame(repository: string, id: string, port: number | undefined,
  record: string, release: () => Promise<void>): Promise<string> {
  let server: ViteDevServer | undefined;
  try {
    await validateGame(repository, id);
    const directory = await gameDirectory(repository, id);
    const { createServer } = await import('vite');
    const token = randomUUID();
    const stopToken = randomUUID();
    let closing: Promise<void> | undefined;
    server = await createServer({
      root: directory,
      plugins: [gameIdentity(token, stopToken, () => closing ??= (async () => {
        try { await server?.close(); } finally { await release(); }
      })())],
      // Automatic playtests use an OS-assigned port, avoiding excluded ranges.
      server: { host: localHost, port: port ?? 0, strictPort: true },
    });
    await server.listen();
    const url = server.resolvedUrls?.local.find((address) => new URL(address).hostname === localHost);
    if (!url) throw new Error('Vite did not provide a loopback game URL.');
    await writeFile(record, JSON.stringify({ url, token, stopToken }));
    // Keep ownership through Vite restarts. The lock expires if the process crashes.
    return url;
  } catch (error) {
    try {
      await server?.close();
    } finally {
      await release();
    }
    if (port !== undefined && (error as NodeJS.ErrnoException).code === 'EACCES') {
      throw new Error(`The operating system did not allow Playtest to listen on ${localHost}:${port}. Choose another port or omit --port.`, { cause: error });
    }
    throw error;
  }
}
