import type { ContentCatalog, GameCondition, GameEffect, SceneManifest } from '@aigdk/schemas';
import type { ElkNode, ElkPoint } from 'elkjs/lib/elk-api.js';

export const sceneCardWidth = 228;
export const sceneCardHeight = 154;

function roundedPath(points: ElkPoint[]) {
  const first = points[0]!;
  const commands = [`M${first.x},${first.y}`];
  for (let index = 1; index < points.length - 1; index++) {
    const previous = points[index - 1]!;
    const corner = points[index]!;
    const next = points[index + 1]!;
    const incoming = Math.hypot(previous.x - corner.x, previous.y - corner.y);
    const outgoing = Math.hypot(next.x - corner.x, next.y - corner.y);
    const radius = Math.min(9, incoming / 2, outgoing / 2);
    if (radius === 0 || (previous.x === corner.x && next.x === corner.x) ||
        (previous.y === corner.y && next.y === corner.y)) {
      commands.push(`L${corner.x},${corner.y}`);
      continue;
    }
    const startX = corner.x + (previous.x - corner.x) * radius / incoming;
    const startY = corner.y + (previous.y - corner.y) * radius / incoming;
    const endX = corner.x + (next.x - corner.x) * radius / outgoing;
    const endY = corner.y + (next.y - corner.y) * radius / outgoing;
    commands.push(`L${startX},${startY} Q${corner.x},${corner.y} ${endX},${endY}`);
  }
  const last = points.at(-1)!;
  return [...commands, `L${last.x},${last.y}`].join(' ');
}

export type SceneRoute = {
  id: string;
  source: string;
  target: string;
  recordId: string;
  kind: 'entrance' | 'hotspot';
  label: string;
  conditions?: GameCondition[];
  viaGameCode?: true;
  shared?: true;
};

export type SceneRouteBundle = {
  id: string;
  source: string;
  target: string;
  twoWay: boolean;
  routes: SceneRoute[];
};

export function bundleSceneRoutes(routes: SceneRoute[]): SceneRouteBundle[] {
  const bundles = new Map<string, SceneRouteBundle>();
  for (const route of routes) {
    const id = 'connection/' + [route.source, route.target].sort().join('/');
    const bundle = bundles.get(id);
    if (bundle) {
      bundle.routes.push(route);
      if (route.source !== bundle.source) bundle.twoWay = true;
    } else {
      bundles.set(id, { id, source: route.source, target: route.target, twoWay: false, routes: [route] });
    }
  }
  return [...bundles.values()];
}

export function readSceneRoutes(scenes: SceneManifest, catalog: ContentCatalog | null): SceneRoute[] {
  const sceneIds = new Set(scenes.map(({ id }) => id));
  const routes: SceneRoute[] = [];
  for (const scene of scenes) {
    for (const entrance of scene.entrances) {
      if (!entrance.destinationSceneId || !sceneIds.has(entrance.destinationSceneId)) continue;
      routes.push({ id: `${scene.id}/entrance/${entrance.id}`, source: scene.id, target: entrance.destinationSceneId,
        recordId: entrance.id, kind: 'entrance', label: entrance.label });
    }
    for (const hotspot of scene.hotspots) {
      const interaction = hotspot.interaction;
      const puzzle = interaction?.type === 'puzzle'
        ? catalog?.find((record) => record.kind === 'puzzle' && record.id === interaction.puzzleId) : undefined;
      const step = puzzle?.kind === 'puzzle' && interaction?.type === 'puzzle'
        ? puzzle.steps.find(({ id }) => id === interaction.stepId) : undefined;
      const beat = interaction?.type === 'beat'
        ? catalog?.find((record) => record.kind === 'beat' && record.id === interaction.beatId) : undefined;
      const effects: GameEffect[] = interaction?.type === 'effects' ? interaction.effects : step?.effects ?? (beat?.kind === 'beat' ? beat.effects : []);
      const explicitTargets = effects.flatMap((effect) => effect.type === 'go-to-scene' ? [effect.sceneId] : []);
      const targets = new Set([...explicitTargets, ...(hotspot.destinationSceneId ? [hotspot.destinationSceneId] : [])]);
      for (const target of targets) {
        if (!sceneIds.has(target)) continue;
        routes.push({ id: `${scene.id}/hotspot/${hotspot.id}/${target}`, source: scene.id, target,
          recordId: hotspot.id, kind: 'hotspot', label: hotspot.label,
          ...(interaction && !explicitTargets.includes(target) ? { viaGameCode: true } : {}),
          ...((step || beat) && explicitTargets.includes(target) ? { shared: true } : {}),
          ...(step?.conditions.length && explicitTargets.includes(target) ? { conditions: step.conditions } : {}) });
      }
    }
  }
  return routes.sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

export type FlowLayout = {
  nodes: Record<string, ElkPoint>;
  edges: Record<string, { path: string; label?: ElkPoint }>;
  groups: { name: string; x: number; y: number; width: number; height: number }[];
};

const folderPrefix = 'folder/';

export function layoutInput(scenes: SceneManifest, bundles: SceneRouteBundle[], startSceneId: string | undefined): ElkNode {
  const children: ElkNode[] = [];
  const folders = new Map<string, ElkNode[]>();
  for (const { id, group } of scenes) {
    const node: ElkNode = { id, width: sceneCardWidth, height: sceneCardHeight };
    if (group === undefined) {
      if (id === startSceneId) node.layoutOptions = { 'elk.layered.layering.layerConstraint': 'FIRST' };
      children.push(node);
      continue;
    }
    let members = folders.get(group);
    if (!members) {
      members = [];
      folders.set(group, members);
      children.push({ id: folderPrefix + group, children: members, layoutOptions: { 'elk.padding': '[top=44,left=24,bottom=24,right=24]' } });
    }
    members.push(node);
  }
  return {
    id: 'flow',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.spacing.nodeNode': '60',
      'elk.layered.spacing.nodeNodeBetweenLayers': '100',
      'elk.layered.cycleBreaking.strategy': 'GREEDY_MODEL_ORDER',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    },
    children,
    edges: bundles.map(({ id, source, target, routes }) => {
      const label = routes.length === 1 ? routes[0]!.label : routes.length + ' routes';
      return { id, sources: [source], targets: [target],
        labels: [{ id: id + '/label', text: label, width: Math.min(196, Math.max(75, label.length * 7 + 16)), height: 24 }] };
    }),
  };
}

export async function arrangeFlow(input: ElkNode, signal: AbortSignal): Promise<FlowLayout> {
  if (!input.children?.length) return { nodes: {}, edges: {}, groups: [] };
  const [{ default: ELK }, { default: workerUrl }] = await Promise.all([
    import('elkjs/lib/elk-api.js'), import('elkjs/lib/elk-worker.min.js?url'),
  ]);
  signal.throwIfAborted();
  const worker = new Worker(workerUrl);
  const engine = new ELK({ workerFactory: () => worker, algorithms: ['layered'] });
  let cancel: () => void = () => {};
  const interrupted = new Promise<never>((_, reject) => {
    cancel = () => reject(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
    worker.addEventListener('error', () => reject(new Error('The Flow layout worker could not run.')), { once: true });
  });
  try {
    const graph = await Promise.race([engine.layout(input), interrupted]);
    const nodes: FlowLayout['nodes'] = {};
    const groups: FlowLayout['groups'] = [];
    for (const { id, x = 0, y = 0, width = 0, height = 0, children } of graph.children ?? []) {
      if (!children) {
        nodes[id] = { x, y };
        continue;
      }
      groups.push({ name: id.slice(folderPrefix.length), x, y, width, height });
      for (const member of children) nodes[member.id] = { x: x + (member.x ?? 0), y: y + (member.y ?? 0) };
    }
    return {
      nodes, groups,
      edges: Object.fromEntries((graph.edges ?? []).map(({ id, sections = [], labels }) => {
        const path = sections.map(({ startPoint, bendPoints = [], endPoint }) =>
          roundedPath([startPoint, ...bendPoints, endPoint])).join(' ');
        const label = labels?.[0];
        return [id, { path, ...(label?.x !== undefined && label.y !== undefined && {
          label: { x: label.x + (label.width ?? 0) / 2, y: label.y + (label.height ?? 0) / 2 },
        }) }];
      })),
    };
  } finally {
    signal.removeEventListener('abort', cancel);
    worker.terminate();
  }
}
