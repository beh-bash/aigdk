import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { startGameDev, stopGameDev } from '@aigdk/devkit/game-dev';
import { extname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { addAsset, addScene, assetPreviewFile, attachAssetFile, connectScenes, inspectGame, listGames, saveHotspot, saveSceneDetails } from '@aigdk/devkit/project';
import { assetRecord, gameId, hotspotRecord, sceneDetails, sceneRecord } from '@aigdk/schemas';
import type { Connect, Plugin } from 'vite';
import type { StudioWorkspace } from '../src/contracts.ts';
import { StudioChat } from './chat.ts';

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
  const chat = new StudioChat();
  const pendingSaves = new Set<string>();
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
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (request.method === 'POST') {
      const isUpload = url.pathname === '/attach-file';
      if (request.headers.origin !== `http://${request.headers.host}` ||
          request.headers['content-type']?.split(';')[0] !== (isUpload ? 'application/octet-stream' : 'application/json')) {
        json(response, 403, { error: 'Open Studio directly to make edits or send messages.' });
        return;
      }
      if (isUpload) {
        const game = gameId.safeParse(url.searchParams.get('game'));
        const asset = gameId.optional().safeParse(url.searchParams.get('asset') ?? undefined);
        const scene = gameId.optional().safeParse(url.searchParams.get('scene') ?? undefined);
        const extension = extname(url.searchParams.get('name') ?? '').toLowerCase();
        const kind = mediaTypes.image.has(extension) ? 'image' : mediaTypes.audio.has(extension) ? 'audio' : null;
        if (!game.success || !asset.success || !scene.success || !!asset.data === !!scene.data || !kind || (scene.data && kind !== 'image')) {
          json(response, 400, { error: 'Choose a supported file for an existing asset or scene.' });
          return;
        }
        if (pendingSaves.has(game.data)) { json(response, 409, { error: 'Another project save is in progress.' }); return; }
        pendingSaves.add(game.data);
        try {
          const chunks: Buffer[] = [];
          let length = 0;
          for await (const chunk of request.iterator({ destroyOnReturn: false })) {
            length += chunk.length;
            if (length > 20 * 1024 * 1024) { request.resume(); json(response, 413, { error: 'Choose a file up to 20 MB.' }); return; }
            chunks.push(chunk);
          }
          if (!length) { json(response, 400, { error: 'The selected file is empty.' }); return; }
          const uploaded = await attachAssetFile(repository, game.data, {
            ...(asset.data ? { assetId: asset.data } : {}),
            ...(scene.data ? { sceneId: scene.data } : {}),
            kind, extension: extension.slice(1), data: Buffer.concat(chunks),
          });
          json(response, 200, uploaded);
        } finally { pendingSaves.delete(game.data); }
        return;
      }
      if (!['/hotspot', '/scene-details', '/chat', '/chat-history', '/playtest', '/stop-playtest', '/add-scene', '/add-asset', '/connect-scenes'].includes(url.pathname)) {
        json(response, 404, { error: 'Studio route not found.' });
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 24_576) {
          json(response, 413, { error: 'The Studio request is too large.' });
          return;
        }
        chunks.push(chunk);
      }
      let body: Record<string, unknown>;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
      } catch {
        json(response, 400, { error: 'Expected a Studio request object.' });
        return;
      }
      const id = gameId.safeParse(body.gameId);
      const sceneId = gameId.optional().safeParse(body.sceneId);
      if (!id.success || !sceneId.success) {
        json(response, 400, { error: 'Select a valid game and scene.' });
        return;
      }
      if (url.pathname === '/playtest') {
        json(response, 200, { url: await startGameDev(repository, id.data) });
        return;
      }
      if (url.pathname === '/stop-playtest') {
        await stopGameDev(repository, id.data);
        json(response, 200, {});
        return;
      }
      if (url.pathname === '/add-asset') {
        const asset = assetRecord.safeParse({
          id: body.id, kind: body.kind, title: body.title, description: body.description,
          provenance: { source: 'Pending creation', rights: 'Rights not recorded' }, sourceFiles: [],
        });
        if (!asset.success) { json(response, 400, { error: 'Enter a title, asset type, and a unique kebab-case ID.' }); return; }
        if (pendingSaves.has(id.data)) { json(response, 409, { error: 'Another project save is in progress.' }); return; }
        pendingSaves.add(id.data);
        try {
          const assets = await addAsset(repository, id.data, asset.data);
          if (!assets) json(response, 409, { error: 'The asset ID is already in use or the registry changed.' });
          else json(response, 200, { assets });
        } finally { pendingSaves.delete(id.data); }
        return;
      }
      if (url.pathname === '/add-scene' || url.pathname === '/connect-scenes') {
        if (pendingSaves.has(id.data)) { json(response, 409, { error: 'Another scene save is in progress.' }); return; }
        pendingSaves.add(id.data);
        try {
          let scenes;
          if (url.pathname === '/add-scene') {
            const scene = sceneRecord.safeParse({
              id: body.id, title: body.title, summary: body.summary, group: body.group, entrances: [], props: [], references: [], hotspots: [],
            });
            if (!scene.success) { json(response, 400, { error: 'Enter a unique kebab-case scene ID, title, and summary.' }); return; }
            scenes = await addScene(repository, id.data, scene.data);
          } else {
            const target = gameId.safeParse(body.targetId);
            const hotspot = gameId.optional().safeParse(body.hotspotId);
            if (!sceneId.data || !target.success || !hotspot.success) {
              json(response, 400, { error: 'Select two scenes to connect.' }); return;
            }
            scenes = await connectScenes(repository, id.data, sceneId.data, target.data, hotspot.data);
          }
          if (scenes) json(response, 200, { scenes });
          else json(response, 409, { error: 'A scene or hotspot changed, or the scene ID is already in use.' });
        } finally {
          pendingSaves.delete(id.data);
        }
        return;
      }
      if (url.pathname === '/hotspot' || url.pathname === '/scene-details') {
        if (!sceneId.data) { json(response, 400, { error: 'Select a scene to edit.' }); return; }
        if (pendingSaves.has(id.data)) {
          json(response, 409, { error: 'Another scene save is in progress. Try again.' });
          return;
        }
        pendingSaves.add(id.data);
        try {
          let scenes;
          if (url.pathname === '/hotspot') {
            const hotspot = hotspotRecord.safeParse(body.hotspot);
            const previous = hotspotRecord.nullable().safeParse(body.previous);
            if (!hotspot.success || !previous.success) {
              json(response, 400, { error: 'Enter a label and a unique kebab-case hotspot ID.' });
              return;
            }
            scenes = await saveHotspot(repository, id.data, sceneId.data, hotspot.data, previous.data);
          } else {
            const details = sceneDetails.safeParse(body.details);
            const previous = sceneDetails.safeParse(body.previous);
            if (!details.success || !previous.success) {
              json(response, 400, { error: 'Enter a scene name, summary, and a role for each asset reference.' });
              return;
            }
            scenes = await saveSceneDetails(repository, id.data, sceneId.data, details.data, previous.data);
          }
          if (scenes) json(response, 200, { scenes });
          else json(response, 409, { error: 'The hotspot or scene changed on disk. Reload the draft before retrying.' });
        } finally {
          pendingSaves.delete(id.data);
        }
        return;
      }
      const threadId = body.threadId ?? null;
      if (threadId !== null && (typeof threadId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(threadId))) {
        json(response, 400, { error: 'Choose a valid Codex chat.' });
        return;
      }
      if (url.pathname === '/chat-history') {
        const cursor = typeof body.cursor === 'string' ? body.cursor : undefined;
        if (threadId) json(response, 200, await chat.history(repository, threadId, cursor));
        else json(response, 200, { threads: await chat.list(repository) });
        return;
      }
      const hotspotId = gameId.optional().safeParse(body.hotspotId);
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!hotspotId.success || !prompt || prompt.length > 4000 || (hotspotId.data && !sceneId.data)) {
        json(response, 400, { error: 'Enter a message of up to 4,000 characters with a valid selection.' });
        return;
      }
      const project = await inspectGame(repository, id.data);
      const scene = project.scenes?.find(({ id }) => id === sceneId.data);
      const hotspot = scene?.hotspots.find(({ id }) => id === hotspotId.data);
      if (!project.game || (sceneId.data && !scene) || (hotspotId.data && !hotspot)) {
        json(response, 409, { error: 'The selected game, scene, or hotspot is no longer available. Refresh and try again.' });
        return;
      }
      const context = JSON.stringify({
        gameId: id.data, gameDirectory: `games/${id.data}`,
        ...(scene ? { sceneFile: `games/${id.data}/content/scenes.json`, sceneId: scene.id } : {}),
        ...(hotspot ? { hotspot } : {}),
      });
      await chat.stream(repository, context, prompt, threadId, response);
      return;
    }
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET, POST');
      json(response, 405, { error: 'Studio supports GET and POST requests.' });
      return;
    }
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
    const file = await assetPreviewFile(repository, id.data, assetId.data, url.searchParams.get('file') ?? undefined)
      .catch(() => undefined);
    const type = file && mediaTypes[file.kind].get(extname(file.path).toLowerCase());
    if (!file || !type) {
      json(response, 404, { error: 'No supported preview for this asset file.' });
      return;
    }
    const info = await stat(file.path);
    response.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size });
    await pipeline(createReadStream(file.path), response);
  }

  return { name: 'aigdk-studio-workspace', configureServer: register };
}
