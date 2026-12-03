import type { ContentCatalog, ContentRecord, GameCondition, GameEffect, GameInteraction, SceneManifest } from '@aigdk/schemas';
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
  unplaced?: true;
  conditions?: GameCondition[];
  viaGameCode?: true;
  shared?: true;
  sharedRecordId?: string;
};

export type SceneRouteBundle = {
  id: string;
  source: string;
  target: string;
  twoWay: boolean;
  routes: SceneRoute[];
};

export function bundleSceneRoutes(routes: SceneRoute[], startSceneId?: string): SceneRouteBundle[] {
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
  return [...bundles.values()].map((bundle) => bundle.twoWay && bundle.target === startSceneId
    ? { ...bundle, source: bundle.target, target: bundle.source } : bundle);
}

export function readSceneRoutes(scenes: SceneManifest, catalog: ContentCatalog | null): SceneRoute[] {
  const sceneIds = new Set(scenes.map(({ id }) => id));
  const records = new Map(catalog?.map((record) => [record.id, record]));
  const routes: SceneRoute[] = [];
  for (const scene of scenes) {
    for (const entrance of scene.entrances) {
      if (!entrance.destinationSceneId || !sceneIds.has(entrance.destinationSceneId)) continue;
      routes.push({ id: `${scene.id}/entrance/${entrance.id}`, source: scene.id, target: entrance.destinationSceneId,
        recordId: entrance.id, kind: 'entrance', label: entrance.label, unplaced: true });
    }
    for (const hotspot of scene.hotspots) {
      const interaction = hotspot.interaction;
      const authored = interaction ? interactionTravel(interaction, records) : undefined;
      const explicitTargets = new Set(authored?.effects.flatMap((effect) => effect.type === 'go-to-scene' ? [effect.sceneId] : []));
      const targets = new Set([...explicitTargets, ...(hotspot.destinationSceneId ? [hotspot.destinationSceneId] : [])]);
      for (const target of targets) {
        if (!sceneIds.has(target)) continue;
        routes.push({ id: `${scene.id}/hotspot/${hotspot.id}/${target}`, source: scene.id, target,
          recordId: hotspot.id, kind: 'hotspot', label: hotspot.label,
          ...(!hotspot.bounds && { unplaced: true }),
          ...(interaction && !explicitTargets.has(target) ? { viaGameCode: true } : {}),
          ...(authored?.recordId && explicitTargets.has(target) ? { shared: true, sharedRecordId: authored.recordId } : {}),
          ...(authored?.conditions?.length && explicitTargets.has(target) ? { conditions: authored.conditions } : {}) });
      }
    }
  }
  return routes.sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

function interactionTravel(interaction: GameInteraction, records: ReadonlyMap<string, ContentRecord>):
  { effects: GameEffect[]; recordId?: string; conditions?: GameCondition[] } | undefined {
  function encounterEffects(id: string) {
    const record = records.get(id);
    return record?.kind === 'encounter' ? record.outcomes.flatMap(({ effects }) => effects) : [];
  }
  switch (interaction.type) {
    case 'effects': return { effects: interaction.effects };
    case 'puzzle': {
      const puzzle = records.get(interaction.puzzleId);
      const step = puzzle?.kind === 'puzzle' && puzzle.steps.find(({ id }) => id === interaction.stepId);
      return step ? { effects: step.effects, conditions: step.conditions, recordId: interaction.puzzleId } : undefined;
    }
    case 'beat': {
      const beat = records.get(interaction.beatId);
      return beat?.kind === 'beat' ? { effects: beat.effects, recordId: beat.id } : undefined;
    }
    case 'encounter': return { effects: encounterEffects(interaction.encounterId), recordId: interaction.encounterId };
    case 'dialogue': {
      const dialogue = records.get(interaction.dialogueId);
      if (dialogue?.kind !== 'dialogue') return;
      const byId = new Map(dialogue.lines.map((line, index) => [line.id, { line, index }]));
      const pending = new Set(dialogue.lines.slice(0, 1).map(({ id }) => id));
      const effects: GameEffect[] = [];
      for (const id of pending) {
        const entry = byId.get(id);
        if (!entry) continue;
        const { line, index } = entry;
        effects.push(...line.onEnter);
        if (!line.choices.length) {
          const next = line.next ?? dialogue.lines[index + 1]?.id;
          if (next) pending.add(next);
        }
        for (const choice of line.choices) {
          effects.push(...choice.effects);
          if (choice.next) pending.add(choice.next);
          if (choice.encounterId) effects.push(...encounterEffects(choice.encounterId));
        }
      }
      return { effects, recordId: dialogue.id };
    }
  }
}

export type FlowLayout = {
  nodes: Record<string, ElkPoint>;
  edges: Record<string, { path: string; label?: ElkPoint }>;
  groups: { name: string; x: number; y: number; width: number; height: number }[];
};

const folderPrefix = 'folder/';

type PositionedEdge = NonNullable<ElkNode['edges']>[number] & { container?: string };

export function positionFlow(graph: ElkNode): FlowLayout {
  const nodes: FlowLayout['nodes'] = {};
  const groups: FlowLayout['groups'] = [];
  const edges: FlowLayout['edges'] = {};
  const origins = new Map<string, ElkPoint>();
  const placedEdges: { edge: PositionedEdge; origin: ElkPoint }[] = [];

  function walk(node: ElkNode, origin: ElkPoint) {
    origins.set(node.id, origin);
    for (const edge of node.edges ?? []) placedEdges.push({ edge, origin });
    for (const child of node.children ?? []) {
      const position = { x: origin.x + (child.x ?? 0), y: origin.y + (child.y ?? 0) };
      if (child.id.startsWith(folderPrefix)) {
        groups.push({ ...position, name: child.id.slice(folderPrefix.length), width: child.width ?? 0, height: child.height ?? 0 });
        walk(child, position);
      } else {
        nodes[child.id] = position;
      }
    }
  }
  walk(graph, { x: 0, y: 0 });

  for (const { edge, origin } of placedEdges) {
    const offset = (edge.container && origins.get(edge.container)) || origin;
    const translate = ({ x, y }: ElkPoint) => ({ x: x + offset.x, y: y + offset.y });
    const path = (edge.sections ?? []).map(({ startPoint, bendPoints = [], endPoint }) =>
      roundedPath([startPoint, ...bendPoints, endPoint].map(translate))).join(' ');
    const label = edge.labels?.[0];
    edges[edge.id] = { path, ...(label?.x !== undefined && label.y !== undefined && {
      label: translate({ x: label.x + (label.width ?? 0) / 2, y: label.y + (label.height ?? 0) / 2 }),
    }) };
  }
  return { nodes, groups, edges };
}

export function fallbackFlow(input: ElkNode): FlowLayout {
  let x = 0;
  const children = input.children?.map((node) => {
    const start = x;
    const members = node.children?.map((child, index) => ({ ...child, x: 24, y: 44 + index * (sceneCardHeight + 40) }));
    const width = sceneCardWidth + (members ? 48 : 0);
    x += width + 100;
    return { ...node, x: start, y: 0, width, ...(members && {
      children: members, height: 68 + members.length * sceneCardHeight + Math.max(0, members.length - 1) * 40,
    }) };
  });
  return positionFlow({ ...input, ...(children && { children }), edges: [] });
}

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
    return positionFlow(await Promise.race([engine.layout(input), interrupted]));
  } finally {
    signal.removeEventListener('abort', cancel);
    worker.terminate();
  }
}
