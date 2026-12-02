import type { ContentCatalog, GameCondition, GameEffect, SceneManifest } from '@aigdk/schemas';
import type { ElkNode, ElkPoint } from 'elkjs/lib/elk-api.js';

export const sceneCardWidth = 212;
export const sceneCardHeight = 60;

export type SceneRoute = {
  id: string;
  source: string;
  target: string;
  recordId: string;
  kind: 'entrance' | 'hotspot';
  label: string;
  conditions?: GameCondition[];
  viaGameCode?: true;
};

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
          ...(step?.conditions.length && explicitTargets.includes(target) ? { conditions: step.conditions } : {}) });
      }
    }
  }
  return routes.sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

export type FlowLayout = {
  nodes: Record<string, ElkPoint>;
  edges: Record<string, { path: string; label?: ElkPoint }>;
};

export function layoutInput(scenes: SceneManifest, routes: SceneRoute[], startSceneId: string | undefined): ElkNode {
  const ids = scenes.map(({ id }) => id).sort((a, b) => Number(b === startSceneId) - Number(a === startSceneId) || a.localeCompare(b, 'en'));
  return {
    id: 'flow',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '60',
      'elk.layered.spacing.nodeNodeBetweenLayers': '100',
      'elk.layered.cycleBreaking.strategy': 'GREEDY_MODEL_ORDER',
    },
    children: ids.map((id) => ({
      id, width: sceneCardWidth, height: sceneCardHeight,
      ...(id === startSceneId && { layoutOptions: { 'elk.layered.layering.layerConstraint': 'FIRST' } }),
    })),
    edges: routes.map(({ id, source, target, label }) => ({ id, sources: [source], targets: [target],
      labels: [{ id: id + '/label', text: label, width: Math.min(196, Math.max(75, label.length * 7 + 16)), height: 24 }] })),
  };
}

export async function arrangeFlow(input: ElkNode, signal: AbortSignal): Promise<FlowLayout> {
  if (!input.children?.length) return { nodes: {}, edges: {} };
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
    return {
      nodes: Object.fromEntries((graph.children ?? []).map(({ id, x = 0, y = 0 }) => [id, { x, y }])),
      edges: Object.fromEntries((graph.edges ?? []).map(({ id, sections = [], labels }) => {
        const path = sections.map(({ startPoint, bendPoints = [], endPoint }) =>
          [startPoint, ...bendPoints, endPoint].map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x},${y}`).join(' ')).join(' ');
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
