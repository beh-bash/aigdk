import { cp, lstat, mkdir, open, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetManifest, gameId, gameManifest, sceneManifest } from '@aigdk/schemas';
import type { AssetManifest, GameManifest, ProjectDiagnostic, SceneManifest } from '@aigdk/schemas';
import type { ZodType } from 'zod';
import { getVisualLook, visualDirection } from './visual-look.ts';
import type { VisualDirection } from './visual-look.ts';

const template = fileURLToPath(new URL('../templates/game/', import.meta.url));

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
    await writeFile(join(directory, 'design', 'visual-direction.json'), json(direction), { flag: 'wx' });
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

export async function readGameVisualDirection(repository: string, id: string): Promise<VisualDirection> {
  return readManifest(await existingGameDirectory(repository, id), 'design/visual-direction.json', visualDirection);
}

async function readScenes(directory: string): Promise<SceneManifest> {
  const file = 'content/scenes.json';
  const exists = await lstat(join(directory, file)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  return exists ? readManifest(directory, file, sceneManifest) : [];
}

export async function sceneBrief(repository: string, id: string, sceneId: string) {
  gameId.parse(sceneId);
  const directory = await existingGameDirectory(repository, id);
  const scene = (await readScenes(directory)).find((record) => record.id === sceneId);
  if (!scene) throw new Error(`Scene "${sceneId}" does not exist in "${id}".`);
  const assets = await readManifest(directory, 'content/assets.json', assetManifest);
  const look = await readGameVisualDirection(repository, id);
  return {
    gameId: id,
    ...scene,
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
    for (const { assetId } of scene.references) {
      if (assets && !assets.some((asset) => asset.id === assetId)) {
        diagnostics.push({
          message: `Scene "${scene.id}" references missing asset "${assetId}".`,
          target: { kind: 'scene', sceneId: scene.id },
        });
      }
    }
    for (const hotspot of scene.hotspots) {
      const { x, y, width, height } = hotspot.bounds;
      const target = { kind: 'hotspot', sceneId: scene.id, hotspotId: hotspot.id } as const;
      if (x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > 1 || y + height > 1) {
        diagnostics.push({ message: `Hotspot "${hotspot.id}" must fit within the scene bounds.`, target });
      }
      if (hotspot.propId && !scene.props.some((prop) => prop.id === hotspot.propId)) {
        diagnostics.push({ message: `Hotspot "${hotspot.id}" references missing prop "${hotspot.propId}".`, target });
      }
    }
  }
  return { game, assets, scenes, diagnostics };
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

async function resolveAssetFile(directory: string, path: string): Promise<string> {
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

export async function runtimeAssetFile(repository: string, id: string, assetId: string) {
  const directory = await existingGameDirectory(repository, id);
  const assets = await readManifest(directory, 'content/assets.json', assetManifest);
  const asset = assets.find((entry) => entry.id === assetId);
  if (!asset?.runtime) return undefined;
  return { kind: asset.kind, path: await resolveAssetFile(directory, asset.runtime) };
}
