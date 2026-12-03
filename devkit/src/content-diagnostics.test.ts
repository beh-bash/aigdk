import { expect, test } from 'vitest';
import { contentCatalog, sceneManifest } from '@aigdk/schemas';
import { contentDiagnostics, contentReferences } from './content-diagnostics.ts';

test('reports the same authored references to validation and the usage browser', () => {
  const scenes = sceneManifest.parse([{ id: 'hall', title: 'Hall', summary: 'A hall.', props: [], references: [], entrances: [],
    hotspots: [{ id: 'switch', label: 'Switch', bounds: { x: 0, y: 0, width: 1, height: 1 },
      interaction: { type: 'effects', effects: [{ type: 'play-audio', assetId: 'click' }, { type: 'give-item', itemId: 'key' }] } }],
  }]);
  const catalog = contentCatalog.parse([{ kind: 'item', id: 'key', title: 'Key', summary: 'Opens a door.' }]);
  const from = { kind: 'hotspot', sceneId: 'hall', hotspotId: 'switch' };
  expect(contentReferences(catalog, scenes)).toEqual([
    { from, title: 'Switch', to: { kind: 'asset', assetId: 'click' } },
    { from, title: 'Switch', to: { kind: 'content', contentId: 'key' } },
  ]);
  expect(contentDiagnostics([], scenes, [])).toEqual([
    { target: from, message: 'Switch: "click" must refer to an audio.' },
    { target: from, message: 'Switch: "key" must refer to item.' },
  ]);
});
