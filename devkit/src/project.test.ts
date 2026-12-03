import { mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import sharp from 'sharp';
import { deliveryFile } from './media.ts';
import { addScene, archiveGame, attachAssetFile, createGame, inspectGame, listGames, organizeScene, organizeSceneGroup, readGameVisualDirection, readProjectVisualDirection, removeGameRecord, saveGameVisualDirection, saveHotspot, saveSceneDetails, sceneBrief, validateGame } from './project.ts';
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
  expect(manifest.devDependencies['@aigdk/devkit']).toBe('workspace:*');
});

test('moves a project to workspace trash and preserves the files for recovery', async () => {
  const project = await createGame(repository, id, 'Archive Fixture');
  await writeFile(join(project, 'unsaved-work.md'), 'local changes');
  const archived = await archiveGame(repository, id);
  expect(archived).toMatch(/^\.aigdk-trash\/empty-fixture-/);
  await expect(listGames(repository)).resolves.toEqual([]);
  await expect(readFile(join(repository, archived, 'unsaved-work.md'), 'utf8')).resolves.toBe('local changes');
  await expect(archiveGame(repository, '../outside')).rejects.toThrow();
  await rename(join(repository, archived), project);
  await expect(validateGame(repository, id)).resolves.toMatchObject({ title: 'Archive Fixture' });
});

test('places root scenes at either end of the explorer order', async () => {
  await createGame(repository, id, 'Explorer Fixture');
  for (const sceneId of ['first', 'second', 'third']) {
    await addScene(repository, id, { id: sceneId, title: sceneId, summary: 'A room.', group: 'Rooms',
      entrances: [], props: [], references: [], hotspots: [] });
  }
  const top = await organizeScene(repository, id, 'second', 'Rooms', undefined, { edge: 'before' });
  expect(top?.map(({ id, group }) => [id, group])).toEqual([
    ['second', undefined], ['first', 'Rooms'], ['third', 'Rooms'],
  ]);
  const bottom = await organizeScene(repository, id, 'second', undefined, undefined, { edge: 'after' });
  expect(bottom?.map(({ id, group }) => [id, group])).toEqual([
    ['first', 'Rooms'], ['third', 'Rooms'], ['second', undefined],
  ]);
});

test('reorders whole scene folders alongside root entries', async () => {
  await createGame(repository, id, 'Explorer Fixture');
  for (const [sceneId, group] of [['first', 'Rooms'], ['root'], ['second', 'Rooms'], ['outside', 'Exterior']] as const) {
    await addScene(repository, id, { id: sceneId, title: sceneId, summary: 'A room.', ...(group && { group }),
      entrances: [], props: [], references: [], hotspots: [] });
  }
  const moved = await organizeSceneGroup(repository, id, 'first', 'Rooms', { anchorId: 'outside', edge: 'after' });
  expect(moved?.map(({ id, group }) => [id, group])).toEqual([
    ['root', undefined], ['outside', 'Exterior'], ['first', 'Rooms'], ['second', 'Rooms'],
  ]);
  const front = await organizeSceneGroup(repository, id, 'first', 'Rooms', { edge: 'before' });
  expect(front?.map(({ id }) => id)).toEqual(['first', 'second', 'root', 'outside']);
  await expect(organizeSceneGroup(repository, id, 'first', 'Rooms', { anchorId: 'second', edge: 'after' })).resolves.toBeNull();
});

test('creates visual direction for older projects and preserves newer edits on disk', async () => {
  const project = await createGame(repository, id, 'Look Fixture');
  await rm(join(project, 'design', 'visual-direction.json'));
  const look = { name: 'Miniatures', summary: 'Handmade sets.', direction: 'Keep the marks from sculpting visible.' };
  const revised = { ...look, direction: 'Keep fingerprints and marks from sculpting visible.' };

  await expect(readProjectVisualDirection(repository, id)).resolves.toBeNull();
  await expect(saveGameVisualDirection(repository, id, look, null)).resolves.toEqual(look);
  await expect(saveGameVisualDirection(repository, id, revised, null)).resolves.toBeNull();
  await expect(saveGameVisualDirection(repository, id, revised, look)).resolves.toEqual(revised);
  await expect(saveGameVisualDirection(repository, id, look, look)).resolves.toBeNull();
  await expect(readProjectVisualDirection(repository, id)).resolves.toEqual(revised);
});

test('keeps one source record and caches lossless browser media at its original dimensions', async () => {
  const directory = await createGame(repository, id, 'Media Fixture');
  await addScene(repository, id, { id: 'room', title: 'Room', summary: 'A room.',
    entrances: [], props: [], references: [], hotspots: [] });
  const png = await sharp({ create: { width: 48, height: 24, channels: 4,
    background: { r: 120, g: 55, b: 30, alpha: 0.5 } } }).png({ compressionLevel: 0 }).toBuffer();
  const { asset, assets, scenes } = await attachAssetFile(repository, id, {
    sceneId: 'room', kind: 'image', extension: 'png', data: png,
  });
  expect(assets).toEqual([asset]);
  expect(asset).toMatchObject({ id: 'room-plate', delivery: 'auto', sourceFiles: ['assets/masters/images/room-plate.png'] });
  expect(asset.runtime).toBeUndefined();
  expect(scenes?.[0]?.references[0]?.assetId).toBe(asset.id);
  const master = join(directory, ...asset.sourceFiles[0]!.split('/'));
  expect(await readFile(master)).toEqual(png);
  const outputs = await Promise.all([deliveryFile(directory, asset), deliveryFile(directory, asset)]);
  const output = outputs[0]!;
  expect(output).toMatch(/\.webp$/);
  expect(outputs[1]).toEqual(output);
  expect(await sharp(output).metadata()).toMatchObject({ width: 48, height: 24, hasAlpha: true });
  expect(await sharp(output).raw().toBuffer()).toEqual(await sharp(png).raw().toBuffer());
  await expect(deliveryFile(directory, { ...asset, delivery: 'original' })).resolves.toEqual(master);
  const revised = await sharp(png).extend({ left: 1, right: 0, top: 0, bottom: 0 }).png({ compressionLevel: 0 }).toBuffer();
  await writeFile(master, revised);
  expect(await deliveryFile(directory, asset)).not.toEqual(output);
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

test('registers a static SVG with its original bytes and credits', async () => {
  const directory = await createGame(repository, id, 'Icon Fixture');
  const newAsset = { id: 'icon-key', title: 'Key', purpose: 'icon' as const,
    provenance: { source: 'Example artist', rights: 'Example license' } };
  const data = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>');
  const options = { newAsset, data, kind: 'image' as const, extension: 'svg' };
  const { asset } = await attachAssetFile(repository, id, options);
  expect(asset).toMatchObject({ ...newAsset, sourceFiles: ['assets/masters/icons/icon-key.svg'] });
  const master = join(directory, 'assets/masters/icons/icon-key.svg');
  expect(await readFile(master)).toEqual(data);
  await expect(deliveryFile(directory, asset)).resolves.toBe(master);
  await expect(attachAssetFile(repository, id, options)).rejects.toThrow('already in use');
  await expect(attachAssetFile(repository, id, { ...options, newAsset: { ...newAsset, id: 'icon-invalid' },
    data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>') })).rejects.toThrow('viewBox');
  await expect(readFile(join(directory, 'assets/masters/icons/icon-invalid.svg'))).rejects.toMatchObject({ code: 'ENOENT' });
  const illustration = await attachAssetFile(repository, id, { ...options,
    newAsset: { id: 'vector-cover', title: 'Vector cover', provenance: newAsset.provenance } });
  expect(illustration.asset.purpose).toBeUndefined();
  expect(illustration.asset.sourceFiles).toEqual(['assets/masters/images/vector-cover.svg']);
  const audio = await attachAssetFile(repository, id, { kind: 'audio', extension: 'wav', data: Buffer.from('audio bytes'),
    newAsset: { id: 'room-tone', title: 'Room tone', provenance: newAsset.provenance } });
  expect(audio.asset.sourceFiles).toEqual(['assets/masters/audio/room-tone.wav']);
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
test('projects one scene and links diagnostics to their source records', async () => {
  const project = await createGame(repository, id, 'Scene Fixture');
  const image = { id: 'room-photo', kind: 'image', provenance: { source: 'fixture', rights: 'fixture' },
    runtime: 'src/assets/room.jpg', sourceFiles: [] };
  await writeFile(join(project, 'content/assets.json'), JSON.stringify([image]));
  const scene = {
    id: 'room', title: 'Room', summary: 'A room with an exit.',
    entrances: [{ id: 'exit', label: 'Exit' }], props: [{ id: 'key', label: 'Key' }],
    references: [{ assetId: 'room-photo', role: 'Layout' }],
    hotspots: [{ id: 'door', label: 'Door', bounds: { x: 0.9, y: 0, width: 0.2, height: 0.2 } }],
  };
  await writeFile(join(project, 'content/scenes.json'), JSON.stringify([
    scene, { ...scene, id: 'other-room', summary: 'Unrelated description' },
  ]));
  const brief = await sceneBrief(repository, id, 'room');
  expect(brief).toMatchObject({ id: 'room', entrances: scene.entrances, props: scene.props,
    references: [{ assetId: 'room-photo', role: 'Layout', asset: image }] });
  expect(JSON.stringify(brief)).not.toContain('Unrelated description');
  expect((await inspectGame(repository, id)).diagnostics).toEqual(expect.arrayContaining([
    expect.objectContaining({ target: { kind: 'asset', assetId: 'room-photo' } }),
    expect.objectContaining({ target: { kind: 'hotspot', sceneId: 'room', hotspotId: 'door' } }),
  ]));
});

test('saves normalized hotspots and rejects a stale edit without overwriting the manifest', async () => {
  const directory = await createGame(repository, id, 'Scene Fixture');
  const file = join(directory, 'content/scenes.json');
  const scene = { id: 'room', title: 'Room', summary: 'Simple room.', group: 'Station',
    entrances: [{ id: 'exit', label: 'Exit', destinationSceneId: 'landing' }],
    props: [], references: [], hotspots: [] };
  const landing = { ...scene, id: 'landing', entrances: [] };
  await writeFile(file, JSON.stringify([scene, landing]));
  const door = { id: 'door', label: 'Door', bounds: { x: 0.8, y: 0.1, width: 0.2, height: 0.1 } };
  const firstSave = [{ ...scene, hotspots: [door] }, landing];
  await expect(saveHotspot(repository, id, 'room', door, null)).resolves.toEqual(firstSave);
  await expect(saveHotspot(repository, id, 'room', { ...door, label: 'Stale' }, null)).resolves.toBeNull();
  expect(JSON.parse(await readFile(file, 'utf8'))).toEqual(firstSave);
  const updated = { ...door, bounds: { ...door.bounds, width: 0.1 } };
  await expect(saveHotspot(repository, id, 'room', updated, door)).resolves.toEqual([
    { ...scene, hotspots: [updated] }, landing,
  ]);
  const previousDetails = { title: scene.title, summary: scene.summary, group: scene.group, references: [] };
  const nextDetails = { title: 'Relay room', summary: scene.summary, references: [] };
  await expect(saveSceneDetails(repository, id, 'room', nextDetails, previousDetails)).resolves.toEqual([
    { ...scene, ...nextDetails, group: undefined, hotspots: [updated] }, landing,
  ]);
  await expect(saveSceneDetails(repository, id, 'room', previousDetails, previousDetails)).resolves.toBeNull();
  await expect(validateGame(repository, id)).resolves.toMatchObject({ id });
});

test('protects linked scenes and removes a hotspot route without deleting the hotspot or its other effects', async () => {
  const project = await createGame(repository, id, 'Route Fixture');
  const file = join(project, 'content/scenes.json');
  const room = { id: 'room', title: 'Room', summary: 'Start here.', entrances: [], props: [], references: [], hotspots: [
    { id: 'door', label: 'Door', destinationSceneId: 'landing', bounds: { x: .1, y: .1, width: .2, height: .2 },
      interaction: { type: 'effects', effects: [{ type: 'set-flag', id: 'door-used', value: true }, { type: 'go-to-scene', sceneId: 'landing' }] } },
  ] };
  await writeFile(file, JSON.stringify([room, { ...room, id: 'landing', title: 'Landing', hotspots: [] }]));

  await expect(removeGameRecord(repository, id, { kind: 'scene', id: 'landing' })).rejects.toThrow('Scene "landing" does not exist');
  const removed = await removeGameRecord(repository, id, { kind: 'route', id: 'door', sceneId: 'room', routeKind: 'hotspot', targetId: 'landing' });
  const hotspot = removed?.scenes?.[0]?.hotspots[0];
  expect(hotspot?.destinationSceneId).toBeUndefined();
  expect(hotspot?.interaction).toEqual({ type: 'effects', effects: [{ type: 'set-flag', id: 'door-used', value: true }] });
  await expect(removeGameRecord(repository, id, { kind: 'scene', id: 'landing' })).resolves.toMatchObject({ scenes: [{ id: 'room' }] });
});
