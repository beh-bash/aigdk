import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createGame, readGameVisualDirection, validateGame } from './project.ts';
import { getVisualLook } from './visual-look.ts';

let repository: string;
const id = 'empty-fixture';

beforeEach(async () => {
  repository = await mkdtemp(join(await realpath(tmpdir()), 'aigdk-project-'));
});

afterEach(async () => {
  await rm(repository, { recursive: true, force: true });
});

test('creates an empty workspace and protects a game with the same ID', async () => {
  const project = await createGame(repository, id, '  Empty Fixture  ');
  await expect(createGame(repository, id, 'Another title')).rejects.toMatchObject({ code: 'EEXIST' });
  await expect(validateGame(repository, id)).resolves.toEqual({
    schemaVersion: 1, id, title: 'Empty Fixture',
  });
  expect(JSON.parse(await readFile(join(project, 'content/assets.json'), 'utf8'))).toEqual([]);
  const manifest = JSON.parse(await readFile(join(project, 'package.json'), 'utf8'));
  expect(manifest.name).toBe(`@aigdk-game/${id}`);
  expect(manifest.scripts.dev).toBe(`pnpm --workspace-root game:dev ${id}`);
  expect(manifest.dependencies['@aigdk/ui']).toBe('workspace:*');
  expect(manifest.dependencies['@aigdk/devkit']).toBeUndefined();
});

test('rejects a missing game, unsafe ID, or mismatched metadata', async () => {
  await expect(validateGame(repository, id)).rejects.toThrow('does not exist');
  await expect(createGame(repository, '../outside', 'Unsafe')).rejects.toThrow();
  const project = await createGame(repository, id, 'Empty Fixture');
  await writeFile(join(project, 'content/game.json'), JSON.stringify({
    schemaVersion: 1, id: 'different-id', title: 'Empty Fixture',
  }));
  await expect(validateGame(repository, id)).rejects.toThrow('must match directory');
});

test('checks asset references and detects an unretrieved LFS object', async () => {
  const project = await createGame(repository, id, 'Empty Fixture');
  const file = 'assets/masters/fixture.png';
  await writeFile(join(project, 'content/assets.json'), JSON.stringify([{
    id: 'asset', kind: 'image', provenance: { source: 'fixture', rights: 'fixture' }, sourceFiles: [file],
  }]));
  await expect(validateGame(repository, id)).rejects.toThrow(file);
  await mkdir(join(project, 'assets/masters'), { recursive: true });
  await writeFile(join(project, file), 'version https://git-lfs.github.com/spec/v1\n');
  await expect(validateGame(repository, id)).rejects.toThrow('Git LFS pointer');
});
test('copies a selected look into editable game-local design data', async () => {
  const look = await getVisualLook('clay-stop-motion');
  const project = await createGame(repository, id, 'Clay Fixture', look);
  await expect(readGameVisualDirection(repository, id)).resolves.toEqual(look);
  const revised = { ...look, direction: 'Painted wooden miniatures.' };
  await writeFile(join(project, 'design/visual-direction.json'), JSON.stringify(revised));
  await expect(readGameVisualDirection(repository, id)).resolves.toEqual(revised);
  await expect(getVisualLook('clay-stop-motion')).resolves.toEqual(look);
});
