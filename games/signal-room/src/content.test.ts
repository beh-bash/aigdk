import { assetManifest, contentCatalog, gameManifest, sceneManifest } from '@aigdk/schemas';
import { expect, test } from 'vitest';
import assets from '../content/assets.json';
import catalog from '../content/catalog.json';
import game from '../content/game.json';
import scenes from '../content/scenes.json';

test('the game content matches its contracts', () => {
  expect(gameManifest.safeParse(game).success).toBe(true);
  expect(assetManifest.safeParse(assets).success).toBe(true);
  expect(sceneManifest.safeParse(scenes).success).toBe(true);
  expect(contentCatalog.safeParse(catalog).success).toBe(true);
});
