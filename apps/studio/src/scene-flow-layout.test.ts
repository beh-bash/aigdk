import { expect, test } from 'vitest';
import type { SceneManifest } from '@aigdk/schemas';
import { bundleSceneRoutes, layoutInput, type SceneRoute } from './scene-flow-layout.ts';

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
