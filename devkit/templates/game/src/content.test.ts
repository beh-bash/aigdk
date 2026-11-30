import { assetManifest, contentCatalog, gameManifest } from '@aigdk/schemas';
import { expect, test } from 'vitest';
import assets from '../content/assets.json';
import catalog from '../content/catalog.json';
import game from '../content/game.json';

test('the game content matches its contracts', () => {
  expect(gameManifest.safeParse(game).success).toBe(true);
  expect(assetManifest.safeParse(assets).success).toBe(true);
  expect(contentCatalog.safeParse(catalog).success).toBe(true);
});
