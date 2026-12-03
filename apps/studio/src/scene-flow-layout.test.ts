import { expect, test } from 'vitest';
import { contentCatalog, sceneManifest, type SceneManifest } from '@aigdk/schemas';
import { bundleSceneRoutes, layoutInput, positionFlow, readSceneRoutes, type SceneRoute } from './scene-flow-layout.ts';

const route = (id: string, source: string, target: string): SceneRoute =>
  ({ id, recordId: id, source, target, kind: 'entrance', label: id });

test('bundles parallel routes by scene pair and keeps every direction inspectable', () => {
  const routes = [route('enter', 'hall', 'yard'), route('unlock', 'hall', 'yard'),
    route('return', 'yard', 'hall'), route('stairs', 'hall', 'cellar')];
  const bundles = bundleSceneRoutes(routes);
  expect(bundles).toEqual([
    { id: 'connection/hall/yard', source: 'hall', target: 'yard', twoWay: true, routes: routes.slice(0, 3) },
    { id: 'connection/cellar/hall', source: 'hall', target: 'cellar', twoWay: false, routes: routes.slice(3) },
  ]);
});

test('uses Explorer folder membership and top-level order in the layout input', () => {
  const scenes: SceneManifest = [['yard', 'Exterior'], ['hall'], ['porch', 'Exterior']].map(([id, group]) => ({
    id: id!, title: id!, summary: id!, ...(group && { group }), hotspots: [], props: [], references: [], entrances: [],
  }));
  const graph = layoutInput(scenes, bundleSceneRoutes([route('enter', 'hall', 'yard')]), undefined);
  expect(graph.children?.map(({ id, children }) => [id, children?.map(({ id }) => id)])).toEqual([
    ['folder/Exterior', ['yard', 'porch']], ['hall', undefined],
  ]);
  expect(graph.edges).toMatchObject([{ sources: ['hall'], targets: ['yard'] }]);
});

test('translates folder-local edge geometry and labels to graph coordinates', () => {
  const first = { id: 'hall', x: 24, y: 44 };
  const second = { id: 'yard', x: 300, y: 44 };
  const edge = {
    id: 'connection/hall/yard', sources: ['hall'], targets: ['yard'], container: 'folder/Rooms',
    sections: [{ id: 'section', startPoint: { x: 252, y: 100 }, endPoint: { x: 300, y: 100 } }],
    labels: [{ id: 'label', x: 262, y: 86, width: 20, height: 12 }],
  };
  const positioned = positionFlow({ id: 'flow', children: [
    { id: 'folder/Rooms', x: 600, y: 80, children: [first, second] },
  ], edges: [edge] });
  expect(positioned.edges[edge.id]).toEqual({ path: 'M852,180 L900,180', label: { x: 872, y: 172 } });
  expect(positioned.nodes.hall).toEqual({ x: 624, y: 124 });
});

test('reads authored travel from reachable dialogue without adding unreachable branches', () => {
  const scenes = sceneManifest.parse(['hall', 'yard', 'cellar'].map((id) => ({
    id, title: id, summary: id, props: [], references: [], entrances: [],
    hotspots: id === 'hall' ? [{ id: 'speak', label: 'Speak', bounds: { x: 0, y: 0, width: 1, height: 1 },
      interaction: { type: 'dialogue', dialogueId: 'guide' } }] : [],
  })));
  const catalog = contentCatalog.parse([{ id: 'guide', kind: 'dialogue', title: 'Guide', summary: 'Directions', lines: [
    { id: 'start', text: 'Which way?', choices: [{ id: 'yard', text: 'Outside', effects: [{ type: 'go-to-scene', sceneId: 'yard' }] }] },
    { id: 'unreachable', text: 'Below', onEnter: [{ type: 'go-to-scene', sceneId: 'cellar' }] },
  ] }]);
  expect(readSceneRoutes(scenes, catalog)).toMatchObject([{ source: 'hall', target: 'yard', sharedRecordId: 'guide' }]);
  expect(readSceneRoutes(scenes, catalog)).toHaveLength(1);
});
