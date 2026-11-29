import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { extname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { inspectGame, listGames, runtimeAssetFile } from '@aigdk/devkit/project';
import { gameId } from '@aigdk/schemas';
import type { Connect, Plugin } from 'vite';
import type { StudioWorkspace } from '../src/contracts.ts';

const mediaTypes = {
  image: new Map([
    ['.avif', 'image/avif'], ['.gif', 'image/gif'], ['.jpeg', 'image/jpeg'],
    ['.jpg', 'image/jpeg'], ['.png', 'image/png'], ['.webp', 'image/webp'],
  ]),
  audio: new Map([
    ['.m4a', 'audio/mp4'], ['.mp3', 'audio/mpeg'], ['.ogg', 'audio/ogg'],
    ['.wav', 'audio/wav'], ['.webm', 'audio/webm'],
  ]),
};

function json(response: ServerResponse, code: number, value: unknown): void {
  response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

export function studioWorkspace(repository: string): Plugin {
  const register = (server: { middlewares: Connect.Server }) => {
    server.middlewares.use('/api/studio', (request, response) => {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(request.headers.host ?? '')) {
        json(response, 403, { error: 'Studio is available on loopback.' });
        return;
      }
      void respond(request, response).catch((error: unknown) => {
        if (response.destroyed) return;
        if (response.headersSent) {
          response.destroy();
          return;
        }
        json(response, 500, { error: error instanceof Error ? error.message : 'Could not read the workspace.' });
      });
    });
  };

  async function respond(request: Connect.IncomingMessage, response: ServerResponse): Promise<void> {
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET');
      json(response, 405, { error: 'Studio accepts read-only requests.' });
      return;
    }
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/health') {
      json(response, 200, { application: 'aigdk-studio', workspace: await realpath(repository) });
      return;
    }
    if (url.pathname === '/workspace') {
      const games = await listGames(repository);
      const selection = games.find((game) => game.id === url.searchParams.get('game')) ?? games[0];
      const snapshot: StudioWorkspace = {
        application: 'aigdk-studio',
        games,
        selected: selection ? { ...selection, ...await inspectGame(repository, selection.id) } : null,
      };
      json(response, 200, snapshot);
      return;
    }

    const match = /^\/media\/([a-z0-9-]+)\/([a-z0-9-]+)$/.exec(url.pathname);
    const id = gameId.safeParse(match?.[1]);
    const assetId = gameId.safeParse(match?.[2]);
    if (!id.success || !assetId.success) {
      json(response, 404, { error: 'Studio route not found.' });
      return;
    }
    const file = await runtimeAssetFile(repository, id.data, assetId.data).catch(() => undefined);
    const type = file && mediaTypes[file.kind].get(extname(file.path).toLowerCase());
    if (!file || !type) {
      json(response, 404, { error: 'No supported runtime preview for this asset.' });
      return;
    }
    const info = await stat(file.path);
    response.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size });
    await pipeline(createReadStream(file.path), response);
  }

  return { name: 'aigdk-studio-workspace', configureServer: register };
}
