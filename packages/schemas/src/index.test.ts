import { expect, test } from 'vitest';
import { assetManifest, gameId, gameManifest } from './index.ts';

test('enforces portable game IDs and an explicit manifest version', () => {
  expect(gameId.safeParse('my-game').success).toBe(true);
  for (const id of ['Name', '../game', 'con', 'aux', 'my--game']) {
    expect(gameId.safeParse(id).success).toBe(false);
  }
  expect(gameManifest.safeParse({ schemaVersion: 2, id: 'my-game', title: 'Test' }).success).toBe(false);
});

test('requires asset provenance, unique IDs, and portable file references', () => {
  const asset = {
    id: 'fixture',
    kind: 'audio',
    provenance: { source: 'Recorded for the game', rights: 'Owned' },
    runtime: 'src/assets/fixture.ogg',
    sourceFiles: ['assets/masters/fixture.wav'],
  };
  expect(assetManifest.safeParse([asset]).success).toBe(true);
  expect(assetManifest.safeParse([asset, asset]).success).toBe(false);
  expect(assetManifest.safeParse([{ ...asset, runtime: 'src/assets/../file.ogg' }]).success).toBe(false);
  expect(assetManifest.safeParse([{ ...asset, runtime: 'src/assets/con.ogg' }]).success).toBe(false);
  expect(assetManifest.safeParse([{ ...asset, provenance: { source: 'Recorded' } }]).success).toBe(false);
});
