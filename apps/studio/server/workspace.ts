import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { startGameDev, stopGameDev } from '@aigdk/devkit/game-dev';
import { deliveryFile } from '@aigdk/devkit/media';
import { extname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { addAsset, addScene, archiveGame, assetPreviewFile, attachAssetFile, connectScenes, createGame, gameDirectory, inspectGame, listGames, organizeScene, organizeSceneGroup, readAsset, readProjectVisualDirection, removeGameRecord, resolveAssetFile, saveContentRecord, saveGameVisualDirection, saveHotspot, saveSceneDetails, setAssetDelivery, type RecordRemoval } from '@aigdk/devkit/project';
import { getVisualLook, listVisualLooks, saveVisualLook, visualDirection } from '@aigdk/devkit/visual-look';
import { assetRecord, contentRecord, gameId, gameManifest, hotspotRecord, sceneDetails, sceneRecord } from '@aigdk/schemas';
import type { Connect, Plugin } from 'vite';
import type { ChatAttachmentContext, ChatReferenceKind, ChatRequestAttachment, StudioWorkspace } from '../src/contracts.ts';
import { StudioChat } from './chat.ts';
import { catalogIcon, searchIcons } from './icon-catalog.ts';
import { mediaTypes, uploadKind, uploadSizeError } from '../src/asset-upload-formats.ts';

function json(response: ServerResponse, code: number, value: unknown): void {
  response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

function isNormalizedPoint(value: unknown): value is { x: number; y: number } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { x, y } = value as { x?: unknown; y?: unknown };
  return typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1 &&
    typeof y === 'number' && Number.isFinite(y) && y >= 0 && y <= 1;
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
      const importing = url.pathname === '/import-asset';
      const isUpload = importing || url.pathname === '/attach-file';
      if (request.headers.origin !== `http://${request.headers.host}` ||
          request.headers['content-type']?.split(';')[0] !== (isUpload ? 'application/octet-stream' : 'application/json')) {
        json(response, 403, { error: 'Open Studio directly to make edits or send messages.' });
        return;
      }
      if (isUpload) {
        const game = gameId.safeParse(url.searchParams.get('game'));
        const asset = gameId.optional().safeParse(url.searchParams.get('asset') ?? undefined);
        const scene = gameId.optional().safeParse(url.searchParams.get('scene') ?? undefined);
        const name = url.searchParams.get('name') ?? '';
        const extension = extname(name).toLowerCase();
        const kind = uploadKind(extension);
        const icon = extension === '.svg';
        const source = url.searchParams.get('source')?.trim();
        const rights = url.searchParams.get('rights')?.trim();
        const newAsset = importing ? assetRecord.safeParse({
          id: url.searchParams.get('id'), title: url.searchParams.get('title'), kind,
          ...(icon ? { purpose: 'icon' } : {}),
          provenance: { source: source || (icon ? '' : 'Uploaded in Studio: ' + name), rights: rights || (icon ? '' : 'Rights not recorded') },
          sourceFiles: [],
        }) : undefined;
        if (!game.success || !asset.success || !scene.success || !kind ||
            (importing ? !newAsset?.success || !!asset.data || !!scene.data : !!asset.data === !!scene.data || !!scene.data && kind !== 'image')) {
          if (importing) {
            json(response, 400, { error: 'Choose a supported file, enter a title and a valid asset ID, and record source and rights for SVG icons.' });
            return;
          }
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
            const sizeError = uploadSizeError(extension, length);
            if (sizeError) { request.resume(); json(response, 413, { error: sizeError }); return; }
            chunks.push(chunk);
          }
          if (!length) { json(response, 400, { error: 'The selected file is empty.' }); return; }
          const uploaded = await attachAssetFile(repository, game.data, {
            ...(newAsset?.success ? { newAsset: newAsset.data } : {}),
            ...(asset.data ? { assetId: asset.data } : {}),
            ...(scene.data ? { sceneId: scene.data } : {}),
            kind, extension: extension.slice(1), data: Buffer.concat(chunks),
          });
          json(response, 200, uploaded);
        } finally { pendingSaves.delete(game.data); }
        return;
      }
      if (!['/hotspot', '/scene-details', '/organize-scene', '/content-record', '/remove-record', '/chat', '/chat-history', '/playtest', '/stop-playtest', '/add-scene', '/add-asset', '/import-icon', '/asset-delivery', '/connect-scenes', '/create-project', '/archive-project', '/visual-direction', '/visual-template'].includes(url.pathname)) {
        json(response, 404, { error: 'Studio route not found.' });
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      const maxBody = ['/content-record', '/visual-direction', '/visual-template', '/import-icon'].includes(url.pathname) ? 512 * 1024
        : url.pathname === '/chat' ? 10 * 1024 * 1024 : 24_576;
      for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        size += chunk.length;
        if (size > maxBody) {
          request.resume();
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
      if (url.pathname === '/visual-direction') {
        const look = visualDirection.safeParse(body.look);
        const previous = visualDirection.nullable().safeParse(body.previous);
        if (!look.success || !previous.success) {
          json(response, 400, { error: 'Enter a name, summary, and image direction.' });
          return;
        }
        if (pendingSaves.has(id.data)) { json(response, 409, { error: 'Another project save is in progress.' }); return; }
        pendingSaves.add(id.data);
        try {
          const saved = await saveGameVisualDirection(repository, id.data, look.data, previous.data);
          if (saved) json(response, 200, { look: saved });
          else json(response, 409, { error: 'Visual direction changed on disk. Reload the file before saving again.' });
        } finally { pendingSaves.delete(id.data); }
        return;
      }
      if (url.pathname === '/visual-template') {
        const template = gameId.safeParse(body.templateId);
        const look = visualDirection.safeParse(body.look);
        if (!template.success || !look.success || template.data === 'project') {
          json(response, 400, { error: 'Enter a template name and a valid template ID other than "project".' });
          return;
        }
        const { name, summary, direction } = look.data;
        await saveVisualLook(template.data, { name, summary, direction });
        json(response, 201, { id: template.data, name, summary });
        return;
      }
      if (['/create-project', '/archive-project', '/playtest'].includes(url.pathname)) {
        if (pendingSaves.has(id.data)) { json(response, 409, { error: 'Another project operation is in progress.' }); return; }
        pendingSaves.add(id.data);
        try {
          if (url.pathname === '/create-project') {
            const title = typeof body.title === 'string' ? body.title.trim() : body.title;
            const manifest = gameManifest.safeParse({ schemaVersion: 1, id: id.data, title });
            if (!manifest.success) { json(response, 400, { error: 'Enter a valid project name.' }); return; }
            await createGame(repository, id.data, manifest.data.title);
            json(response, 201, { id: id.data });
          } else if (url.pathname === '/archive-project') {
            await stopGameDev(repository, id.data);
            json(response, 200, { archive: await archiveGame(repository, id.data) });
          } else {
            json(response, 200, { url: await startGameDev(repository, id.data) });
          }
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
            json(response, 409, { error: 'A project with that ID already exists.' });
          } else throw error;
        } finally { pendingSaves.delete(id.data); }
        return;
      }
      if (url.pathname === '/stop-playtest') {
        await stopGameDev(repository, id.data);
        json(response, 200, {});
        return;
      }
      if (url.pathname === '/content-record') {
        const record = contentRecord.safeParse(body.record);
        const previous = contentRecord.nullable().safeParse(body.previous);
        if (!record.success || !previous.success) {
          const issues = !record.success ? record.error.issues : !previous.success ? previous.error.issues : [];
          json(response, 400, { error: issues.map((issue) => [issue.path.join('.'), issue.message].filter(Boolean).join(': ')).join('\n') });
          return;
        }
        if (pendingSaves.has(id.data)) { json(response, 409, { error: 'Another project save is in progress.' }); return; }
        pendingSaves.add(id.data);
        try {
          const catalog = await saveContentRecord(repository, id.data, record.data, previous.data);
          if (catalog) json(response, 200, { catalog });
          else json(response, 409, { error: 'This record changed on disk or its ID is already in use.' });
        } finally { pendingSaves.delete(id.data); }
        return;
      }
      if (url.pathname === '/remove-record') {
        const record = gameId.safeParse(body.id);
        const target = gameId.safeParse(body.targetId);
        const { kind, routeKind } = body;
        let removal: RecordRemoval | undefined;
        if (record.success) {
          if (kind === 'scene' || kind === 'asset' || kind === 'content') removal = { kind, id: record.data };
          if (sceneId.data && (kind === 'hotspot' || kind === 'variant' || kind === 'entrance')) {
            removal = { kind, id: record.data, sceneId: sceneId.data };
          }
          if (sceneId.data && kind === 'route' && target.success && (routeKind === 'entrance' || routeKind === 'hotspot')) {
            removal = { kind, id: record.data, sceneId: sceneId.data, targetId: target.data, routeKind };
          }
        }
        if (!removal) { json(response, 400, { error: 'Select a valid record to delete.' }); return; }
        if (pendingSaves.has(id.data)) { json(response, 409, { error: 'Another project save is in progress.' }); return; }
        pendingSaves.add(id.data);
        try {
          const result = await removeGameRecord(repository, id.data, removal);
          if (result) json(response, 200, result);
          else json(response, 409, { error: 'The record changed on disk. Refresh the workspace before retrying.' });
        } finally { pendingSaves.delete(id.data); }
        return;
      }
      if (url.pathname === '/import-icon') {
        const { pack, name, svg } = body;
        const credit = typeof body.credit === 'string' ? body.credit.trim().slice(0, 1000) : '';
        const icon = typeof pack === 'string' && typeof name === 'string' ? catalogIcon(pack, name) : undefined;
        const source = icon ? `${icon.library}: ${icon.title} (${icon.source})` : body.source;
        const rights = icon ? [icon.license, icon.licenseUrl, credit].filter(Boolean).join(' · ') : body.rights;
        const asset = assetRecord.safeParse({ id: body.id, title: body.title, kind: 'image', purpose: 'icon',
          sourceFiles: [], provenance: { source, rights } });
        const svgSource = icon?.svg ?? (pack === undefined && typeof svg === 'string' ? svg : undefined);
        if (!asset.success || !asset.data.title || !svgSource || (icon?.needsCredit && !credit)) {
          json(response, 400, { error: 'Choose an icon or SVG and provide a title, unique kebab-case ID, and any required credits.' });
          return;
        }
        if (pendingSaves.has(id.data)) { json(response, 409, { error: 'Another project save is in progress.' }); return; }
        pendingSaves.add(id.data);
        try {
          const imported = await attachAssetFile(repository, id.data, {
            newAsset: asset.data, kind: 'image', extension: 'svg', data: Buffer.from(svgSource),
          });
          json(response, 200, imported);
        } finally { pendingSaves.delete(id.data); }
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
      if (url.pathname === '/asset-delivery') {
        const asset = gameId.safeParse(body.assetId);
        const { delivery } = body;
        if (!asset.success || (delivery !== 'auto' && delivery !== 'lossless' && delivery !== 'original')) {
          json(response, 400, { error: 'Choose an asset and a delivery setting.' }); return;
        }
        if (pendingSaves.has(id.data)) { json(response, 409, { error: 'Another project save is in progress.' }); return; }
        pendingSaves.add(id.data);
        try {
          const assets = await setAssetDelivery(repository, id.data, asset.data, delivery);
          if (assets) json(response, 200, { assets });
          else json(response, 409, { error: 'This asset does not support that delivery setting or changed on disk.' });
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
            const legacy = gameId.optional().safeParse(body.legacyId);
            if (!sceneId.data || !target.success || !hotspot.success || !legacy.success || (hotspot.data && legacy.data)) {
              json(response, 400, { error: 'Select two scenes to connect.' }); return;
            }
            scenes = await connectScenes(repository, id.data, sceneId.data, target.data, hotspot.data, legacy.data);
          }
          if (scenes) json(response, 200, { scenes });
          else json(response, 409, { error: 'A scene or hotspot changed, or the scene ID is already in use.' });
        } finally {
          pendingSaves.delete(id.data);
        }
        return;
      }
      if (url.pathname === '/hotspot' || url.pathname === '/scene-details' || url.pathname === '/organize-scene') {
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
          } else if (url.pathname === '/organize-scene') {
            const previous = sceneDetails.shape.group.nullable().safeParse(body.previousGroup);
            const group = sceneDetails.shape.group.nullable().safeParse(body.group);
            const anchor = gameId.optional().safeParse(body.anchorId);
            const edge = body.edge;
            const hasEdge = edge === 'before' || edge === 'after';
            const moveGroup = body.moveGroup === true;
            if (!previous.success || previous.data === undefined || !group.success || !anchor.success ||
                group.data === undefined ||
                (edge !== undefined && !hasEdge) || (anchor.data && !hasEdge) ||
                (!anchor.data && hasEdge && group.data !== null) ||
                (moveGroup && (typeof previous.data !== 'string' || group.data !== null || !hasEdge))) {
              json(response, 400, { error: 'Choose a destination and scene position.' });
              return;
            }
            const placement = hasEdge ? { ...(anchor.data && { anchorId: anchor.data }), edge } as const : undefined;
            scenes = moveGroup && typeof previous.data === 'string' && placement
              ? await organizeSceneGroup(repository, id.data, sceneId.data, previous.data, placement)
              : await organizeScene(repository, id.data, sceneId.data, previous.data ?? undefined, group.data ?? undefined, placement);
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
          else json(response, 409, { error: 'The hotspot or scene changed on disk. Refresh the workspace before retrying.' });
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
      const requested = body.attachments ?? [];
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!Array.isArray(requested) || requested.length > 12 || requested.some((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return true;
        const reference = item as Record<string, unknown>;
        const kind = reference.kind;
        const point = reference.point;
        if (typeof kind !== 'string' || !['scene', 'variant', 'hotspot', 'point', 'content', 'asset', 'screenshot'].includes(kind) ||
          !gameId.safeParse(reference.id).success ||
          (reference.sceneId !== undefined && !gameId.safeParse(reference.sceneId).success) ||
          (reference.variantId !== undefined && !gameId.safeParse(reference.variantId).success) ||
          (reference.note !== undefined && (typeof reference.note !== 'string' || reference.note.length > 500)) ||
          (['variant', 'hotspot', 'point'].includes(kind) && !gameId.safeParse(reference.sceneId).success) ||
          (kind === 'point' && !isNormalizedPoint(point)) ||
          (kind !== 'point' && point !== undefined)) return true;
        if (kind === 'screenshot') {
          return typeof reference.id !== 'string' || !reference.id.startsWith('workspace-shot-') ||
            typeof reference.imageDataUrl !== 'string' || reference.imageDataUrl.length > 710_000 ||
            !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(reference.imageDataUrl) ||
            !Array.isArray(reference.markers) || reference.markers.length > 20 ||
            !reference.markers.every(isNormalizedPoint);
        }
        return reference.markers !== undefined || reference.imageDataUrl !== undefined;
      }) || !prompt || prompt.length > 4000) {
        json(response, 400, { error: 'Enter a message up to 4,000 characters and attach up to 12 valid Studio references.' });
        return;
      }
      const attachments: ChatRequestAttachment[] = requested.map((item) => {
        const reference = item as Record<string, unknown>;
        return { kind: reference.kind as ChatReferenceKind, id: reference.id as string,
          ...(typeof reference.sceneId === 'string' ? { sceneId: reference.sceneId } : {}),
          ...(typeof reference.variantId === 'string' ? { variantId: reference.variantId } : {}),
          ...(reference.point && typeof reference.point === 'object' ? { point: reference.point as { x: number; y: number } } : {}),
          ...(Array.isArray(reference.markers) ? { markers: reference.markers as { x: number; y: number }[] } : {}),
          ...(typeof reference.imageDataUrl === 'string' ? { imageDataUrl: reference.imageDataUrl } : {}) };
      });
      const project = await inspectGame(repository, id.data);
      if (!project.game) {
        json(response, 409, { error: 'The selected game is no longer available. Refresh and try again.' });
        return;
      }
      const assets = project.assets ?? [];
      const assetFiles = (assetIds: (string | undefined)[]) => [...new Set(assetIds.flatMap((assetId) => {
        const asset = assets.find(({ id }) => id === assetId);
        return asset ? [...asset.sourceFiles, ...(asset.runtime ? [asset.runtime] : [])].map((path) => `games/${id.data}/${path}`) : [];
      }))];
      const resolved: ChatAttachmentContext[] = [];
      const images: string[] = [];
      let pointNumber = 0;
      for (const reference of attachments) {
        let title = reference.id;
        let record: unknown;
        let files: string[] = [];
        if (reference.kind === 'scene') {
          const scene = project.scenes?.find(({ id }) => id === reference.id);
          if (!scene) { json(response, 409, { error: 'An attached scene is no longer available. Refresh and try again.' }); return; }
          title = scene.title; record = scene;
          files = [`games/${id.data}/content/scenes.json`, ...assetFiles([scene.backgroundAssetId,
            ...scene.references.map(({ assetId }) => assetId), ...(scene.variants ?? []).map(({ assetId }) => assetId),
            ...(scene.props ?? []).map(({ assetId }) => assetId), ...(scene.actors ?? []).map(({ assetId }) => assetId)])];
        } else if (reference.kind === 'variant') {
          const scene = project.scenes?.find(({ id }) => id === reference.sceneId);
          const variant = scene?.variants?.find(({ id }) => id === reference.id);
          if (!scene || !variant) { json(response, 409, { error: 'An attached scene variant is no longer available. Refresh and try again.' }); return; }
          title = scene.title + ' / ' + variant.label; record = { sceneId: scene.id, sceneTitle: scene.title, variant };
          files = [`games/${id.data}/content/scenes.json`, ...assetFiles([variant.assetId])];
        } else if (reference.kind === 'hotspot') {
          const scene = project.scenes?.find(({ id }) => id === reference.sceneId);
          const hotspot = scene?.hotspots.find(({ id }) => id === reference.id);
          if (!scene || !hotspot) { json(response, 409, { error: 'An attached hotspot is no longer available. Refresh and try again.' }); return; }
          title = scene.title + ' / ' + hotspot.label; record = { sceneId: scene.id, sceneTitle: scene.title, hotspot };
          files = [`games/${id.data}/content/scenes.json`, ...assetFiles([scene.backgroundAssetId])];
        } else if (reference.kind === 'point') {
          const scene = project.scenes?.find(({ id }) => id === reference.sceneId);
          const variant = scene?.variants?.find(({ id }) => id === reference.variantId);
          if (!scene || (reference.variantId && !variant) || !reference.point) {
            json(response, 409, { error: 'An attached scene point is no longer available. Refresh and try again.' }); return;
          }
          const { x, y } = reference.point;
          pointNumber += 1;
          title = `Point ${pointNumber} · ${scene.title}${variant ? ' / ' + variant.label : ''} · ${Math.round(x * 100)}%, ${Math.round(y * 100)}%`;
          record = { number: pointNumber, sceneId: scene.id, sceneTitle: scene.title, variant: variant ?? null,
            point: { x, y, xPercent: Math.round(x * 100), yPercent: Math.round(y * 100) } };
          files = [`games/${id.data}/content/scenes.json`, ...assetFiles([variant?.assetId, scene.backgroundAssetId,
            ...scene.references.map(({ assetId }) => assetId)])];
        } else if (reference.kind === 'content') {
          const content = project.catalog?.find(({ id }) => id === reference.id);
          if (!content) { json(response, 409, { error: 'An attached content record is no longer available. Refresh and try again.' }); return; }
          title = content.title; record = content;
          files = [`games/${id.data}/content/catalog.json`, ...assetFiles([...content.references.map(({ assetId }) => assetId),
            ...content.variants.map(({ assetId }) => assetId)])];
        } else if (reference.kind === 'asset') {
          const asset = assets.find(({ id }) => id === reference.id);
          if (!asset) { json(response, 409, { error: 'An attached asset is no longer available. Refresh and try again.' }); return; }
          title = asset.title ?? asset.id; record = asset;
          files = [`games/${id.data}/content/assets.json`, ...assetFiles([asset.id])];
        } else {
          const imageNumber = images.length + 1;
          title = 'Screenshot ' + imageNumber;
          record = { imageIndex: imageNumber, points: (reference.markers ?? []).map((marker, index) => ({
            number: index + 1, xPercent: Math.round(marker.x * 100), yPercent: Math.round(marker.y * 100),
          })) };
          images.push(reference.imageDataUrl!);
        }
        resolved.push({ kind: reference.kind, id: reference.id, title, record, files: [...new Set(files)] });
      }
      const context = JSON.stringify({
        gameId: id.data, gameDirectory: `games/${id.data}`, attachments: resolved,
        ...(images.length ? { screenshotGuide: 'Images follow in screenshot number order. Marker coordinates are percentages from the image top-left.' } : {}),
      });
      await chat.stream(repository, context, prompt, threadId, response, images);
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
    if (url.pathname === '/icons') {
      const page = Number(url.searchParams.get('page') ?? '0');
      if (!Number.isSafeInteger(page) || page < 0) { json(response, 400, { error: 'Choose a valid icon results page.' }); return; }
      json(response, 200, searchIcons((url.searchParams.get('query') ?? '').slice(0, 100), url.searchParams.get('pack') ?? 'gi', page));
      return;
    }
    if (url.pathname === '/icon-preview') {
      const icon = catalogIcon(url.searchParams.get('pack') ?? '', url.searchParams.get('name') ?? '');
      if (!icon) { json(response, 404, { error: 'Icon not found.' }); return; }
      response.writeHead(200, {
        'Content-Type': 'image/svg+xml', 'Content-Security-Policy': "sandbox; default-src 'none'",
        'Cache-Control': 'private, max-age=3600',
      });
      response.end(icon.svg);
      return;
    }
    if (url.pathname === '/visual-direction') {
      const id = gameId.safeParse(url.searchParams.get('game'));
      if (!id.success) { json(response, 400, { error: 'Choose a valid project.' }); return; }
      const [look, templates] = await Promise.all([readProjectVisualDirection(repository, id.data), listVisualLooks()]);
      json(response, 200, { look, templates });
      return;
    }
    if (url.pathname === '/visual-template') {
      const id = gameId.safeParse(url.searchParams.get('id'));
      if (!id.success) { json(response, 400, { error: 'Choose a valid template.' }); return; }
      json(response, 200, { look: await getVisualLook(id.data) });
      return;
    }

    const match = /^\/media\/([a-z0-9-]+)\/([a-z0-9-]+)$/.exec(url.pathname);
    const id = gameId.safeParse(match?.[1]);
    const assetId = gameId.safeParse(match?.[2]);
    if (!id.success || !assetId.success) {
      json(response, 404, { error: 'Studio route not found.' });
      return;
    }
    const directory = await gameDirectory(repository, id.data);
    const asset = await readAsset(directory, assetId.data).catch(() => undefined);
    const selected = url.searchParams.get('file');
    if (asset && url.searchParams.has('details')) {
      const originals = await Promise.all(asset.sourceFiles.map(async (path) => ({
        path,
        bytes: await resolveAssetFile(directory, path).then((file) => stat(file)).then(({ size }) => size).catch(() => null),
      })));
      try {
        const runtime = await deliveryFile(directory, asset);
        json(response, 200, { originals, runtime: runtime ? {
          bytes: (await stat(runtime)).size, extension: extname(runtime),
          generated: asset.delivery !== undefined && runtime !== await resolveAssetFile(directory, asset.sourceFiles[0]!),
        } : null });
      } catch (error) {
        json(response, 200, { originals, runtime: null, error: error instanceof Error ? error.message : 'Could not prepare the game-ready file.' });
      }
      return;
    }
    const runtime = asset && !selected && await deliveryFile(directory, asset).catch(() => undefined);
    const file = runtime && asset ? { path: runtime, kind: asset.kind }
      : await assetPreviewFile(repository, id.data, assetId.data, selected ?? undefined).catch(() => undefined);
    const type = file && mediaTypes[file.kind].get(extname(file.path).toLowerCase());
    if (!file || !type) {
      json(response, 404, { error: 'No supported preview for this asset file.' });
      return;
    }
    const info = await stat(file.path);
    if (type === 'image/svg+xml') response.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    response.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size });
    await pipeline(createReadStream(file.path), response);
  }

  return { name: 'aigdk-studio-workspace', configureServer: register };
}
