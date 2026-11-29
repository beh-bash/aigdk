import { cp, lstat, mkdir, open, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetManifest, gameId, gameManifest } from '@aigdk/schemas';
import type { GameManifest } from '@aigdk/schemas';
import type { ZodType } from 'zod';

const template = fileURLToPath(new URL('../templates/game/', import.meta.url));

export async function gameDirectory(repository: string, id: string): Promise<string> {
  gameId.parse(id);
  const root = await realpath(repository);
  const games = join(root, 'games');
  await mkdir(games, { recursive: true });
  if ((await lstat(games)).isSymbolicLink()) {
    throw new Error('The games directory must be inside the workspace.');
  }
  return join(games, id);
}

export async function createGame(repository: string, id: string, title: string): Promise<string> {
  const manifest = gameManifest.parse({ schemaVersion: 1, id, title });
  const directory = await gameDirectory(repository, id);
  await mkdir(directory);
  try {
    for (const entry of await readdir(template)) {
      await cp(join(template, entry), join(directory, entry), {
        recursive: true, force: false, errorOnExist: true,
      });
    }
    const packageFile = join(directory, 'package.json');
    const packageTemplate = JSON.parse(await readFile(packageFile, 'utf8'));
    await writeFile(packageFile, json({ ...packageTemplate, name: `@aigdk-game/${id}` }));
    await writeFile(join(directory, 'content', 'game.json'), json(manifest), { flag: 'wx' });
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
    const source = await readFile(join(directory, filename), 'utf8');
    return schema.parse(JSON.parse(source));
  } catch (error) {
    throw new Error(`${filename}: ${error instanceof Error ? error.message : error}`);
  }
}

export async function validateGame(repository: string, id: string): Promise<GameManifest> {
  const directory = await gameDirectory(repository, id);
  const entry = await lstat(directory).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') throw new Error(`Game "${id}" does not exist.`);
    throw error;
  });
  if (!entry.isDirectory()) throw new Error(`Game "${id}" must be a workspace directory.`);
  const game = await readManifest(directory, 'content/game.json', gameManifest);
  if (game.id !== id) throw new Error(`content/game.json: ID "${game.id}" must match directory "${id}".`);

  const assets = await readManifest(directory, 'content/assets.json', assetManifest);
  const errors: string[] = [];
  for (const asset of assets) {
    const paths = asset.runtime ? [...asset.sourceFiles, asset.runtime] : asset.sourceFiles;
    for (const path of paths) {
      try {
        await validateAssetFile(directory, path);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push(`Asset "${asset.id}" (${path}): ${message}`);
      }
    }
  }
  if (errors.length) throw new Error(errors.join('\n'));
  return game;
}

async function validateAssetFile(directory: string, path: string): Promise<void> {
  const resolved = await realpath(resolve(directory, path));
  const subpath = relative(directory, resolved);
  if (subpath === '..' || subpath.startsWith(`..${sep}`) || isAbsolute(subpath)) {
    throw new Error('File resolves outside the game directory.');
  }
  if (!(await lstat(resolved)).isFile()) throw new Error('Expected a regular file.');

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
}
