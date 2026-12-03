import { randomUUID } from 'node:crypto';
import { cp, lstat, mkdir, open, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetManifest, contentCatalog, gameId, gameManifest, sceneDetails, sceneManifest } from '@aigdk/schemas';
import type { AssetManifest, ContentCatalog, ContentRecord, GameManifest, ProjectDiagnostic, SceneDetails, SceneManifest } from '@aigdk/schemas';
import type { ZodType } from 'zod';
import { getVisualLook, visualDirection } from './visual-look.ts';
import type { VisualDirection } from './visual-look.ts';
import { contentDiagnostics } from './content-diagnostics.ts';
import { validateIconSvg } from './icon-svg.ts';

const template = fileURLToPath(new URL('../templates/game/', import.meta.url));
const visualDirectionPath = 'design/visual-direction.json';

async function gamesDirectory(repository: string): Promise<string> {
  const root = await realpath(repository);
  const games = join(root, 'games');
  const entry = await lstat(games).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (entry && !entry.isDirectory()) {
    throw new Error('The games directory must be inside the workspace.');
  }
  return games;
}

export async function gameDirectory(repository: string, id: string): Promise<string> {
  return join(await gamesDirectory(repository), gameId.parse(id));
}

export async function createGame(repository: string, id: string, title: string, look?: VisualDirection): Promise<string> {
  const manifest = gameManifest.parse({ schemaVersion: 1, id, title });
  const direction = visualDirection.parse(look ?? await getVisualLook('casual-photo'));
  const directory = await gameDirectory(repository, id);
  await mkdir(dirname(directory), { recursive: true });
  await mkdir(directory);
  try {
    for (const entry of await readdir(template)) {
      await cp(join(template, entry), join(directory, entry), {
        recursive: true, force: false, errorOnExist: true,
      });
    }
    const packageFile = join(directory, 'package.json');
    const packageTemplate = JSON.parse(await readFile(packageFile, 'utf8'));
    await writeFile(packageFile, json({
      ...packageTemplate,
      name: `@aigdk-game/${id}`,
      scripts: { ...packageTemplate.scripts, dev: `pnpm --workspace-root game:dev ${id}` },
    }));
    await writeFile(join(directory, 'content', 'game.json'), json(manifest), { flag: 'wx' });
    await mkdir(join(directory, 'design'));
    await writeFile(join(directory, visualDirectionPath), json(direction), { flag: 'wx' });
    return directory;
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

function json(value: unknown): string {
  return JSON.stringify(value, null, 2) + '\n';
}

async function readManifest<T>(directory: string, filename: string, schema: ZodType<T>): Promise<T> {
  try {
    const source = await readFile(await resolveGameFile(directory, filename), 'utf8');
    const result = schema.safeParse(JSON.parse(source));
    if (!result.success) {
      throw new Error(result.error.issues.map((issue) =>
        issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
      ).join('\n'));
    }
    return result.data;
  } catch (error) {
    throw new Error(`${filename}: ${error instanceof Error ? error.message : error}`);
  }
}

async function existingGameDirectory(repository: string, id: string): Promise<string> {
  const directory = await gameDirectory(repository, id);
  const entry = await lstat(directory).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') throw new Error(`Game "${id}" does not exist.`);
    throw error;
  });
  if (!entry.isDirectory()) throw new Error(`Game "${id}" must be a workspace directory.`);
  return directory;
}

export async function archiveGame(repository: string, id: string): Promise<string> {
  const directory = await existingGameDirectory(repository, id);
  await readGame(directory, id);
  const repositoryRoot = dirname(dirname(directory));
  const trash = join(repositoryRoot, '.aigdk-trash');
  await mkdir(trash, { recursive: true });
  if (!(await lstat(trash)).isDirectory()) throw new Error('The project trash must be a workspace directory.');
  const archive = join(trash, `${id}-${randomUUID()}`);
  await rename(directory, archive);
  return relative(repositoryRoot, archive).split(sep).join('/');
}

export async function readGameVisualDirection(repository: string, id: string): Promise<VisualDirection> {
  return readManifest(await existingGameDirectory(repository, id), visualDirectionPath, visualDirection);
}

export async function readProjectVisualDirection(repository: string, id: string): Promise<VisualDirection | null> {
  const directory = await existingGameDirectory(repository, id);
  const entry = await lstat(join(directory, visualDirectionPath)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  return entry ? readManifest(directory, visualDirectionPath, visualDirection) : null;
}

export async function saveGameVisualDirection(repository: string, id: string, next: VisualDirection, previous: VisualDirection | null) {
  const directory = await existingGameDirectory(repository, id);
  const path = join(directory, visualDirectionPath);
  const folder = dirname(path);
  const look = visualDirection.parse(next);
  await mkdir(folder, { recursive: true });
  if (!(await lstat(folder)).isDirectory() || relative(folder, await realpath(folder)) !== '') {
    throw new Error('Expected a regular design directory in the game folder.');
  }
  const entry = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (entry && (!entry.isFile() || entry.nlink !== 1)) throw new Error('Expected a regular visual direction file.');
  const original = entry ? await readFile(path, 'utf8') : undefined;
  const current = original === undefined ? null : visualDirection.parse(JSON.parse(original));
  if (JSON.stringify(current) !== JSON.stringify(previous)) return null;
  if (original !== undefined) return await replaceManifest(path, original, look) ? look : null;
  try { await writeFile(path, json(look), { flag: 'wx' }); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return null;
    throw error;
  }
  return look;
}

async function readScenes(directory: string): Promise<SceneManifest> {
  const file = 'content/scenes.json';
  const exists = await lstat(join(directory, file)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  return exists ? readManifest(directory, file, sceneManifest) : [];
}

const catalogPath = 'content/catalog.json';

async function readCatalog(directory: string): Promise<ContentCatalog> {
  const exists = await lstat(join(directory, catalogPath)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  return exists ? readManifest(directory, catalogPath, contentCatalog) : [];
}

export async function saveContentRecord(repository: string, game: string, record: ContentRecord, previous: ContentRecord | null) {
  const directory = await existingGameDirectory(repository, game);
  const path = join(directory, catalogPath);
  const folder = dirname(path);
  if (relative(folder, await realpath(folder)) !== '' || !(await lstat(folder)).isDirectory()) {
    throw new Error('Expected a game content directory.');
  }
  const original = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (original !== undefined && (relative(path, await resolveGameFile(directory, catalogPath)) !== '' || (await lstat(path)).nlink !== 1)) {
    throw new Error('Expected a regular content catalog.');
  }
  const current = original === undefined ? [] : contentCatalog.parse(JSON.parse(original));
  const existing = current.find(({ id }) => id === record.id);
  if (JSON.stringify(existing ?? null) !== JSON.stringify(previous) || (existing && existing.kind !== record.kind)) return null;
  const next = contentCatalog.parse(existing ? current.map((entry) => entry.id === record.id ? record : entry) : [...current, record]);
  const scenes = await readScenes(directory);
  const assets = await readManifest(directory, 'content/assets.json', assetManifest);
  checkNewLinks(contentDiagnostics(current, scenes, assets), contentDiagnostics(next, scenes, assets));
  if (original !== undefined) return await replaceManifest(path, original, next) ? next : null;
  try {
    await writeFile(path, json(next), { flag: 'wx' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return null;
    throw error;
  }
  return next;
}

function checkNewLinks(before: ProjectDiagnostic[], after: ProjectDiagnostic[]) {
  const existing = new Set(before.map((issue) => JSON.stringify(issue)));
  const issue = after.find((entry) => !existing.has(JSON.stringify(entry)));
  if (issue) throw new Error(issue.message);
}

type Hotspot = SceneManifest[number]['hotspots'][number];
type Asset = AssetManifest[number];

export async function addAsset(repository: string, id: string, asset: Asset): Promise<AssetManifest | null> {
  const directory = await existingGameDirectory(repository, id);
  const { file, original, assets } = await editableAssets(directory);
  if (assets.some(({ id }) => id === asset.id)) return null;
  const next = assetManifest.parse([...assets, asset]);
  return await replaceManifest(file, original, next) ? next : null;
}

export async function setAssetDelivery(repository: string, id: string, assetId: string, delivery: NonNullable<Asset['delivery']>) {
  const directory = await existingGameDirectory(repository, id);
  const { file, original, assets } = await editableAssets(directory);
  const asset = assets.find((entry) => entry.id === assetId);
  if (!asset?.delivery || (delivery === 'lossless' && asset.kind !== 'image')) return null;
  const next = assetManifest.parse(assets.map((entry) => entry.id === assetId ? { ...entry, delivery } : entry));
  return await replaceManifest(file, original, next) ? next : null;
}

async function editableAssets(directory: string) {
  const manifest = 'content/assets.json';
  const file = await resolveGameFile(directory, manifest);
  if (relative(join(directory, manifest), file) !== '' || (await lstat(file)).nlink !== 1) {
    throw new Error('Expected a regular asset manifest in the game’s content folder.');
  }
  const original = await readFile(file, 'utf8');
  return { file, original, assets: assetManifest.parse(JSON.parse(original)) };
}

export async function attachAssetFile(repository: string, game: string, options: {
  assetId?: string;
  sceneId?: string;
  newAsset?: Pick<Asset, 'id' | 'title' | 'provenance' | 'purpose'>;
  kind: Asset['kind'];
  extension: string;
  data: Uint8Array;
}): Promise<{ assets: AssetManifest; asset: Asset; scenes?: SceneManifest }> {
  const directory = await existingGameDirectory(repository, game);
  const { file, original, assets } = await editableAssets(directory);
  const { sceneId, assetId, newAsset, kind, extension, data } = options;
  if (!/^[a-z0-9]{1,5}$/.test(extension) || !data.byteLength) throw new Error('Choose a supported, non-empty media file.');
  if (extension === 'svg') validateIconSvg(data);
  let asset: Asset;
  if (newAsset) {
    if (assets.some(({ id }) => id === newAsset.id)) throw new Error('The asset ID is already in use.');
    asset = { ...newAsset, id: gameId.parse(newAsset.id), kind, sourceFiles: [] };
  } else if (sceneId) {
    const scene = (await readScenes(directory)).find(({ id }) => id === sceneId);
    if (!scene || kind !== 'image') throw new Error('Choose an image for an existing scene.');
    const base = scene.id.slice(0, 54).replace(/-$/, '') + '-plate';
    let id = base;
    for (let index = 2; assets.some((entry) => entry.id === id); index++) id = `${base}-${index}`;
    asset = { id, title: scene.title + ' image', kind: 'image',
      provenance: { source: 'Uploaded in Studio', rights: 'Rights not recorded' }, sourceFiles: [] };
  } else {
    const existing = assets.find(({ id }) => id === assetId);
    if (!existing) throw new Error('The selected asset is missing.');
    if (existing.kind !== kind) throw new Error('Choose a file that matches the asset type.');
    if (existing.runtime || existing.delivery) throw new Error('This asset already has media.');
    asset = existing;
  }
  const category = asset.purpose === 'icon' ? 'icons' : kind === 'audio' ? 'audio' : 'images';
  const master = `assets/masters/${category}/${asset.id}.${extension}`;
  for (const path of ['assets', 'assets/masters', `assets/masters/${category}`]) {
    const folder = join(directory, path);
    await mkdir(folder).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'EEXIST') throw error; });
    if (!(await lstat(folder)).isDirectory()) throw new Error('Expected a game asset folder.');
  }
  const destination = join(directory, master);
  asset = { ...asset, delivery: 'auto', sourceFiles: [master, ...asset.sourceFiles], provenance: asset.provenance.source === 'Pending creation'
    ? { ...asset.provenance, source: 'Uploaded in Studio' } : asset.provenance };
  const next = assetManifest.parse(sceneId || newAsset ? [...assets, asset] : assets.map((entry) => entry.id === asset.id ? asset : entry));
  const handle = await open(destination, 'wx');
  let committed = false;
  try {
    try { await handle.writeFile(data); } finally { await handle.close(); }
    if (!await replaceManifest(file, original, next)) throw new Error('The asset registry changed. Try attaching the file again.');
    committed = true;
  } finally {
    if (!committed) await rm(destination, { force: true });
  }
  if (!sceneId) return { assets: next, asset };
  const scenes = await editScene(repository, game, sceneId, (scene) => {
    scene.backgroundAssetId = asset.id;
    scene.references.unshift({ assetId: asset.id, role: 'Scene background' });
    return true;
  });
  if (!scenes) throw new Error('The image was registered. Add it to the scene using Asset references.');
  return { assets: next, asset, scenes };
}

export async function saveHotspot(repository: string, id: string, sceneId: string,
  hotspot: Hotspot, previous: Hotspot | null): Promise<SceneManifest | null> {
  return editScene(repository, id, sceneId, (scene) => {
    const index = scene.hotspots.findIndex((record) => record.id === hotspot.id);
    if (JSON.stringify(scene.hotspots[index] ?? null) !== JSON.stringify(previous)) return false;
    if (hotspot.bounds) {
      const { x, y, width, height } = hotspot.bounds;
      if (!fitsScene(x, y, width, height)) throw new Error('Hotspot bounds must fit inside the image.');
      if (hotspot.points && (hotspot.points.some((point) => point.x < x - 1e-9 || point.y < y - 1e-9 ||
        point.x > x + width + 1e-9 || point.y > y + height + 1e-9) ||
        Math.abs(hotspot.points.reduce((area, point, i, points) => {
          const next = points[(i + 1) % points.length]!;
          return area + point.x * next.y - next.x * point.y;
        }, 0)) < 1e-8)) throw new Error('Draw a polygon with an area inside the hotspot bounds.');
    }
    if (index < 0) scene.hotspots.push(hotspot);
    else scene.hotspots[index] = hotspot;
    return true;
  });
}

export async function addScene(repository: string, id: string, scene: SceneManifest[number]): Promise<SceneManifest | null> {
  const directory = await existingGameDirectory(repository, id);
  const path = join(directory, 'content', 'scenes.json');
  try {
    const content = await realpath(dirname(path));
    if (relative(dirname(path), content) !== '') throw new Error('Expected a game content directory.');
    await writeFile(path, json(sceneManifest.parse([scene])), { flag: 'wx' });
    return [scene];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    return updateScenes(repository, id, (scenes) => {
      if (scenes.some(({ id }) => id === scene.id)) return false;
      scenes.push(scene);
      return true;
    });
  }
}

export async function connectScenes(repository: string, id: string, sourceId: string, targetId: string,
  hotspotId?: string, legacyId?: string): Promise<SceneManifest | null> {
  return updateScenes(repository, id, (scenes) => {
    const source = scenes.find(({ id }) => id === sourceId);
    const target = scenes.find(({ id }) => id === targetId);
    if (!source || !target || source === target) return false;
    if (hotspotId) {
      const hotspot = source.hotspots.find(({ id }) => id === hotspotId);
      if (!hotspot?.bounds) return false;
      if (hotspot.interaction) throw new Error('This hotspot already runs an interaction. Edit that interaction or choose another hotspot.');
      if (hotspot.destinationSceneId && hotspot.destinationSceneId !== targetId) {
        throw new Error('This hotspot already has a destination. Edit that route or choose another hotspot.');
      }
      hotspot.destinationSceneId = targetId;
    } else {
      const legacy = source.entrances.find(({ id, destinationSceneId }) => id === legacyId && destinationSceneId === targetId);
      if (legacyId && !legacy) return false;
      if (!legacy && source.hotspots.some(({ bounds, destinationSceneId }) => !bounds && destinationSceneId === targetId)) return true;
      const base = targetId.slice(0, 54).replace(/-$/, '');
      let draftId = legacy?.id ?? `to-${base}`;
      for (let suffix = 2; source.hotspots.some(({ id }) => id === draftId); suffix++) draftId = `to-${base}-${suffix}`;
      source.hotspots.push({ id: draftId, label: legacy?.label ?? `To ${target.title}`, destinationSceneId: targetId });
      if (legacy) source.entrances = source.entrances.filter(({ id }) => id !== legacy.id);
    }
    return true;
  });
}

export type RecordRemoval =
  | { kind: 'scene' | 'asset' | 'content'; id: string }
  | { kind: 'hotspot' | 'variant' | 'entrance'; id: string; sceneId: string }
  | { kind: 'route'; id: string; sceneId: string; targetId: string; routeKind: 'entrance' | 'hotspot' };

export type RemovalResult = { scenes?: SceneManifest; catalog?: ContentCatalog; assets?: AssetManifest };

export async function removeGameRecord(repository: string, game: string, removal: RecordRemoval): Promise<RemovalResult | null> {
  const { kind, id } = removal;
  const directory = await existingGameDirectory(repository, game);
  if (kind === 'asset' || kind === 'content') {
    const scenes = await readScenes(directory);
    if (kind === 'asset') {
      const { file, original, assets } = await editableAssets(directory);
      const next = assets.filter((entry) => entry.id !== id);
      const catalog = await readCatalog(directory);
      checkNewLinks(contentDiagnostics(catalog, scenes, assets), contentDiagnostics(catalog, scenes, next));
      return next.length === assets.length || await replaceManifest(file, original, next) ? { assets: next } : null;
    }
    const file = await resolveGameFile(directory, catalogPath);
    if (relative(join(directory, catalogPath), file) !== '' || (await lstat(file)).nlink !== 1) {
      throw new Error('Expected a regular content catalog.');
    }
    const original = await readFile(file, 'utf8');
    const catalog = contentCatalog.parse(JSON.parse(original));
    const next = catalog.filter((entry) => entry.id !== id);
    const assets = await readManifest(directory, 'content/assets.json', assetManifest);
    checkNewLinks(contentDiagnostics(catalog, scenes, assets), contentDiagnostics(next, scenes, assets));
    return next.length === catalog.length || await replaceManifest(file, original, next) ? { catalog: next } : null;
  }
  const scenes = await updateScenes(repository, game, async (records, directory) => {
    if (kind === 'scene') {
      if ((await readGame(directory, game)).startSceneId === id) throw new Error('Choose a different game start scene before deleting this one.');
      const index = records.findIndex((scene) => scene.id === id);
      if (index >= 0) records.splice(index, 1);
      return true;
    }
    if (!('sceneId' in removal)) return false;
    const scene = records.find(({ id }) => id === removal.sceneId);
    if (!scene) return false;
    if (kind === 'variant') {
      if (scene.variants) scene.variants = scene.variants.filter((variant) => variant.id !== id);
    } else if (kind === 'hotspot') {
      scene.hotspots = scene.hotspots.filter((hotspot) => hotspot.id !== id);
    } else if (kind === 'entrance') {
      scene.entrances = scene.entrances.filter((entrance) => entrance.id !== id);
    } else if (kind === 'route' && removal.routeKind === 'entrance') {
      scene.entrances = scene.entrances.filter((entrance) => entrance.id !== id || entrance.destinationSceneId !== removal.targetId);
    } else if (kind === 'route') {
      const hotspot = scene.hotspots.find((entry) => entry.id === id);
      if (!hotspot) return true;
      const action = hotspot.interaction;
      if (action?.type === 'puzzle' || action?.type === 'beat') {
        const catalog = await readCatalog(directory);
        const effects = catalog.flatMap((record) => {
          if (action.type === 'beat' && record.kind === 'beat' && record.id === action.beatId) return record.effects;
          if (action.type === 'puzzle' && record.kind === 'puzzle' && record.id === action.puzzleId) {
            return record.steps.find(({ id }) => id === action.stepId)?.effects ?? [];
          }
          return [];
        });
        if (effects.some((effect) => effect.type === 'go-to-scene' && effect.sceneId === removal.targetId)) {
          throw new Error('This route is defined by a shared puzzle or story beat. Edit the linked content to remove it.');
        }
      }
      if (hotspot.destinationSceneId === removal.targetId) {
        if (!hotspot.bounds && !action) scene.hotspots = scene.hotspots.filter((entry) => entry !== hotspot);
        else delete hotspot.destinationSceneId;
      }
      if (action?.type === 'effects') {
        action.effects = action.effects.filter((effect) => effect.type !== 'go-to-scene' || effect.sceneId !== removal.targetId);
      }
    }
    return true;
  });
  return scenes ? { scenes } : null;
}

type ScenePlacement = { anchorId?: string; edge: 'before' | 'after' };

export async function organizeSceneGroup(repository: string, id: string, sceneId: string,
  group: string, { anchorId, edge }: ScenePlacement): Promise<SceneManifest | null> {
  return updateScenes(repository, id, (scenes) => {
    const members = scenes.filter((scene) => scene.group === group);
    if (!members.some((scene) => scene.id === sceneId)) return false;
    const anchor = anchorId === undefined ? undefined : scenes.find((scene) => scene.id === anchorId);
    if (anchorId !== undefined && (!anchor || anchor.group === group)) return false;
    const remaining = scenes.filter((scene) => scene.group !== group);
    let position = edge === 'before' ? 0 : remaining.length;
    if (anchor) {
      position = remaining.findIndex((scene) => anchor.group === undefined ? scene === anchor : scene.group === anchor.group);
      if (edge === 'after') {
        position += 1;
        while (anchor.group !== undefined && remaining[position]?.group === anchor.group) position += 1;
      }
    }
    remaining.splice(position, 0, ...members);
    scenes.splice(0, scenes.length, ...remaining);
    return true;
  });
}

function moveSceneToGroup(scenes: SceneManifest, scene: SceneManifest[number], group: string | undefined) {
  if (scene.group === group) return;
  const lastSibling = scenes.filter((entry) => entry.group === group).at(-1);
  scene.group = group;
  if (!lastSibling) return;
  scenes.splice(scenes.indexOf(scene), 1);
  scenes.splice(scenes.indexOf(lastSibling) + 1, 0, scene);
}

export async function organizeScene(repository: string, id: string, sceneId: string,
  previousGroup: string | undefined, group: string | undefined, placement?: ScenePlacement): Promise<SceneManifest | null> {
  return updateScenes(repository, id, (scenes) => {
    const scene = scenes.find((entry) => entry.id === sceneId);
    if (!scene || (scene.group !== previousGroup && scene.group !== group)) return false;
    if (!placement) {
      moveSceneToGroup(scenes, scene, group);
      return true;
    }
    if (placement.anchorId === undefined) {
      if (group !== undefined) return false;
      scenes.splice(scenes.indexOf(scene), 1);
      scene.group = undefined;
      scenes.splice(placement.edge === 'before' ? 0 : scenes.length, 0, scene);
      return true;
    }
    const siblings = scenes.filter((entry) => entry !== scene && entry.group === group);
    const anchorIndex = siblings.findIndex(({ id }) => id === placement.anchorId);
    if (anchorIndex === -1) return false;
    const offset = placement.edge === 'after' ? 1 : 0;
    if (scene.group === group) {
      siblings.splice(anchorIndex + offset, 0, scene);
      let siblingIndex = 0;
      for (let index = 0; index < scenes.length; index++) {
        if (scenes[index]?.group === group) scenes[index] = siblings[siblingIndex++]!;
      }
      return true;
    }
    const anchor = siblings[anchorIndex]!;
    scenes.splice(scenes.indexOf(scene), 1);
    scene.group = group;
    scenes.splice(scenes.indexOf(anchor) + offset, 0, scene);
    return true;
  });
}

export async function saveSceneDetails(repository: string, id: string, sceneId: string,
  details: SceneDetails, previous: SceneDetails): Promise<SceneManifest | null> {
  return updateScenes(repository, id, async (scenes, directory) => {
    const scene = scenes.find((entry) => entry.id === sceneId);
    if (!scene) return false;
    const { title, summary, group, references, locationId, backgroundAssetId, actors, onEnter, variants } = scene;
    const current = sceneDetails.parse({ title, summary, group, references, locationId, backgroundAssetId, actors, onEnter, variants,
      props: previous.props === undefined && details.props === undefined ? undefined : scene.props,
      entrances: previous.entrances === undefined && details.entrances === undefined ? undefined : scene.entrances });
    if (JSON.stringify(current) !== JSON.stringify(previous)) return false;
    if (JSON.stringify(references) !== JSON.stringify(details.references)) {
      const assets = await readManifest(directory, 'content/assets.json', assetManifest);
      if (details.references.some(({ assetId }) => !assets.some(({ id }) => id === assetId))) {
        throw new Error('Choose references from the game’s asset registry.');
      }
    }
    if (details.entrances?.some((entry) => entry.destinationSceneId &&
        !scene.entrances.some(({ id, destinationSceneId }) => id === entry.id && destinationSceneId === entry.destinationSceneId) &&
        !scenes.some(({ id }) => id === entry.destinationSceneId))) {
      throw new Error('Choose an existing scene for each entrance destination.');
    }
    const { props, entrances, group: nextGroup, ...settings } = details;
    moveSceneToGroup(scenes, scene, nextGroup);
    Object.assign(scene, settings);
    if (props !== undefined) scene.props = props;
    if (entrances !== undefined) scene.entrances = entrances;
    for (const key of ['locationId', 'backgroundAssetId', 'actors', 'onEnter', 'variants'] as const) {
      if (details[key] === undefined) delete scene[key];
    }
    return true;
  });
}

async function editScene(repository: string, id: string, sceneId: string,
  edit: (scene: SceneManifest[number], directory: string) => boolean | Promise<boolean>): Promise<SceneManifest | null> {
  return updateScenes(repository, id, (scenes, directory) => {
    const scene = scenes.find((record) => record.id === sceneId);
    return scene ? edit(scene, directory) : false;
  });
}

async function updateScenes(repository: string, id: string,
  edit: (scenes: SceneManifest, directory: string) => boolean | Promise<boolean>): Promise<SceneManifest | null> {
  const directory = await existingGameDirectory(repository, id);
  const path = join(directory, 'content', 'scenes.json');
  const file = await resolveGameFile(directory, 'content/scenes.json');
  if (relative(path, file) !== '' || (await lstat(path)).nlink !== 1) {
    throw new Error('Expected a regular scene manifest in the game’s content folder.');
  }
  const original = await readFile(file, 'utf8');
  const scenes = sceneManifest.parse(JSON.parse(original));
  const before = structuredClone(scenes);
  if (!await edit(scenes, directory)) return null;
  const updated = sceneManifest.parse(scenes);
  const catalog = await readCatalog(directory);
  const assets = await readManifest(directory, 'content/assets.json', assetManifest);
  checkNewLinks(contentDiagnostics(catalog, before, assets), contentDiagnostics(catalog, updated, assets));
  return await replaceManifest(file, original, updated) ? updated : null;
}

async function replaceManifest(file: string, original: string, updated: unknown): Promise<boolean> {
  const temporary = join(dirname(file), `.studio-${randomUUID()}.tmp`);
  try {
    await writeFile(temporary, json(updated), { flag: 'wx' });
    if (await readFile(file, 'utf8') !== original) return false;
    await rename(temporary, file);
    return true;
  } finally {
    await rm(temporary, { force: true });
  }
}

function fitsScene(x: number, y: number, width: number, height: number) {
  return x >= 0 && y >= 0 && width > 0 && height > 0 &&
    x + width <= 1 + Number.EPSILON && y + height <= 1 + Number.EPSILON;
}

export async function sceneBrief(repository: string, id: string, sceneId: string) {
  gameId.parse(sceneId);
  const directory = await existingGameDirectory(repository, id);
  const scene = (await readScenes(directory)).find((record) => record.id === sceneId);
  if (!scene) throw new Error(`Scene "${sceneId}" does not exist in "${id}".`);
  const assets = await readManifest(directory, 'content/assets.json', assetManifest);
  const catalog = await readCatalog(directory);
  const look = await readGameVisualDirection(repository, id);
  return {
    gameId: id,
    ...scene,
    location: catalog.find(({ id }) => id === scene.locationId) ?? null,
    cast: (scene.actors ?? []).map((placement) => ({ ...placement, actor: catalog.find(({ id }) => id === placement.actorId) ?? null })),
    visualDirection: look.direction,
    references: scene.references.map((reference) => ({
      ...reference,
      asset: assets.find((asset) => asset.id === reference.assetId) ?? null,
    })),
  };
}

async function readGame(directory: string, id: string): Promise<GameManifest> {
  const game = await readManifest(directory, 'content/game.json', gameManifest);
  if (game.id !== id) throw new Error(`content/game.json: ID "${game.id}" must match directory "${id}".`);
  return game;
}

export async function listGames(repository: string): Promise<{ id: string; title: string }[]> {
  const games = await gamesDirectory(repository);
  const entries = await readdir(games, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const projects = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const id = entry.name;
    if (!entry.isDirectory() || !gameId.safeParse(id).success) continue;
    const directory = join(games, id);
    const manifest = await lstat(join(directory, 'content', 'game.json')).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined;
      throw error;
    });
    if (!manifest) continue;
    const title = await readGame(directory, id).then((game) => game.title, () => id);
    projects.push({ id, title });
  }
  return projects;
}

export async function inspectGame(repository: string, id: string) {
  const directory = await existingGameDirectory(repository, id);
  const diagnostics: ProjectDiagnostic[] = [];
  let game: GameManifest | null = null;
  let assets: AssetManifest | null = null;
  let scenes: SceneManifest | null = null;
  let catalog: ContentCatalog | null = null;
  try {
    game = await readGame(directory, id);
  } catch (error) {
    diagnostics.push({ message: error instanceof Error ? error.message : String(error) });
  }
  try {
    assets = await readManifest(directory, 'content/assets.json', assetManifest);
  } catch (error) {
    diagnostics.push({ message: error instanceof Error ? error.message : String(error) });
  }
  try {
    scenes = await readScenes(directory);
  } catch (error) {
    diagnostics.push({ message: error instanceof Error ? error.message : String(error) });
  }
  if (game?.startSceneId && scenes && !scenes.some(({ id: sceneId }) => sceneId === game.startSceneId)) {
    diagnostics.push({ message: `The game start points to missing scene "${game.startSceneId}".` });
  }
  try {
    catalog = await readCatalog(directory);
    diagnostics.push(...contentDiagnostics(catalog, scenes, assets));
  } catch (error) {
    diagnostics.push({ message: error instanceof Error ? error.message : String(error) });
  }
  for (const asset of assets ?? []) {
    const paths = asset.runtime ? [...asset.sourceFiles, asset.runtime] : asset.sourceFiles;
    for (const path of paths) {
      try {
        await resolveAssetFile(directory, path);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        diagnostics.push({
          message: `Asset "${asset.id}" (${path}): ${message}`,
          target: { kind: 'asset', assetId: asset.id },
        });
      }
    }
  }
  for (const scene of scenes ?? []) {
    for (const prop of scene.props) {
      if (prop.assetId && assets && !assets.some(({ id }) => id === prop.assetId)) {
        diagnostics.push({ message: `Prop "${prop.id}" references missing asset "${prop.assetId}".`,
          target: { kind: 'scene', sceneId: scene.id } });
      }
    }
    for (const hotspot of scene.hotspots) {
      if (!hotspot.bounds) continue;
      const { x, y, width, height } = hotspot.bounds;
      const target = { kind: 'hotspot', sceneId: scene.id, hotspotId: hotspot.id } as const;
      if (!fitsScene(x, y, width, height)) {
        diagnostics.push({ message: `Hotspot "${hotspot.id}" must fit within the scene bounds.`, target });
      }
    }
  }
  return { game, assets, scenes, catalog, diagnostics };
}

export async function validateGame(repository: string, id: string): Promise<GameManifest> {
  const { game, diagnostics } = await inspectGame(repository, id);
  if (!game || diagnostics.length) throw new Error(diagnostics.map(({ message }) => message).join('\n'));
  return game;
}

async function resolveGameFile(directory: string, path: string): Promise<string> {
  const resolved = await realpath(resolve(directory, path));
  const subpath = relative(directory, resolved);
  if (subpath === '..' || subpath.startsWith(`..${sep}`) || isAbsolute(subpath)) {
    throw new Error('File resolves outside the game directory.');
  }
  if (!(await lstat(resolved)).isFile()) throw new Error('Expected a regular file.');
  return resolved;
}

export async function resolveAssetFile(directory: string, path: string): Promise<string> {
  const resolved = await resolveGameFile(directory, path);
  const file = await open(resolved);
  try {
    const header = Buffer.alloc(64);
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    if (header.toString('utf8', 0, bytesRead).startsWith('version https://git-lfs.github.com/spec/v1')) {
      throw new Error('Git LFS pointer detected. Run git lfs pull to retrieve the asset.');
    }
  } finally {
    await file.close();
  }
  return resolved;
}

export async function readAsset(directory: string, assetId: string) {
  const assets = await readManifest(directory, 'content/assets.json', assetManifest);
  return assets.find((entry) => entry.id === assetId);
}

export async function assetPreviewFile(repository: string, id: string, assetId: string, selectedPath?: string) {
  const directory = await existingGameDirectory(repository, id);
  const asset = await readAsset(directory, assetId);
  if (!asset) return undefined;
  const path = selectedPath ?? asset.runtime ?? asset.sourceFiles[0];
  if (!path || (path !== asset.runtime && !asset.sourceFiles.includes(path))) return undefined;
  return { kind: asset.kind, path: await resolveAssetFile(directory, path) };
}
