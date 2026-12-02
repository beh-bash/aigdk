import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { Background, Handle, Position, ReactFlow, type Connection, type Edge, type Node, type NodeProps, type OnNodesChange, type ReactFlowInstance, type Viewport } from '@xyflow/react';
import { Plus } from './studio-icons.tsx';
import type { SceneManifest } from '@aigdk/schemas';
import { Button } from './button.tsx';
import { studioPost } from './studio-api.ts';
import { FlowLoading } from './studio-feedback.tsx';
import { ViewportControls } from './viewport-controls.tsx';
import '@xyflow/react/style.css';

type SceneNode = Node<{
  scene: SceneManifest[number];
  choose: (id: string, hotspot?: string) => void;
}, 'scene'>;

function SceneCard({ data: { scene, choose }, selected }: NodeProps<SceneNode>) {
  return <article className="flow-scene-card" data-selected={selected}>
    <Handle type="target" position={Position.Left} id="entrance" />
    <header><strong>{scene.title}</strong><Handle type="source" position={Position.Right} id="scene" /></header>
    {scene.hotspots.map((hotspot) => <div className="flow-hotspot" key={hotspot.id}>
      <button type="button" className="nodrag" onClick={(event) => { event.stopPropagation(); choose(scene.id, hotspot.id); }}>
        {hotspot.label}
      </button>
      <Handle type="source" position={Position.Right} id={`hotspot:${hotspot.id}`} />
    </div>)}
    {!!scene.props.length && <small>Props · {scene.props.map(({ label }) => label).join(', ')}</small>}
    {!!scene.references.length && <small>Assets · {scene.references.map(({ assetId }) => assetId).join(', ')}</small>}
  </article>;
}

const nodeTypes = { scene: SceneCard };

export type SceneGraphHandle = { centerScene: (id: string) => void };
export type FlowCamera = { viewport: Viewport; sceneId: string | undefined };

function centerScene(instance: ReactFlowInstance<SceneNode, Edge> | null, id: string) {
  if (!instance?.getNode(id)) return;
  const { x, y, width, height } = instance.getNodesBounds([id]);
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180;
  void instance.setCenter(x + width / 2, y + height / 2, { zoom: instance.getZoom(), duration });
}

export function SceneGraph({ ref, gameId, cameras, scenes, selected, choose, openCanvas, onSave, addScene }: {
  ref: Ref<SceneGraphHandle>;
  gameId: string;
  cameras: Map<string, FlowCamera>;
  scenes: SceneManifest;
  selected?: string | undefined;
  choose: (id: string, hotspot?: string) => void;
  openCanvas: (id: string) => void;
  onSave: (scenes: SceneManifest) => void;
  addScene: () => void;
}) {
  const [savedCamera] = useState(() => cameras.get(gameId));
  const [returnTarget, setReturnTarget] = useState(() => savedCamera && savedCamera.sceneId !== selected ? selected : undefined);
  const [zoom, setZoom] = useState(savedCamera?.viewport.zoom ?? 1);
  const [initialized, setInitialized] = useState(false);
  const graph = useRef<HTMLElement>(null);
  const flow = useRef<ReactFlowInstance<SceneNode, Edge>>(null);
  const currentScene = useRef(selected);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [measurements, setMeasurements] = useState<Record<string, { width: number; height: number }>>({});
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    if (!ready && initialized && scenes.every(({ id }) => measurements[id])) setReady(true);
  }, [ready, initialized, measurements, scenes]);

  useLayoutEffect(() => { currentScene.current = selected; }, [selected]);
  useLayoutEffect(() => () => {
    const viewport = flow.current?.getViewport();
    if (viewport) cameras.set(gameId, { viewport, sceneId: currentScene.current });
  }, [cameras, gameId]);

  useEffect(() => {
    if (!returnTarget) return;
    if (selected !== returnTarget) {
      setReturnTarget(undefined);
      return;
    }
    if (initialized && measurements[returnTarget]) {
      centerScene(flow.current, returnTarget);
      setReturnTarget(undefined);
    }
  }, [initialized, measurements, returnTarget, selected]);

  useImperativeHandle(ref, () => ({
    centerScene: (id) => centerScene(flow.current, id),
  }), []);

  // Explorer order is editable. Use scene IDs to keep the graph layout independent.
  const rowHeight = 220 + Math.max(0, ...scenes.map(({ hotspots }) => hotspots.length)) * 30;
  const nodes: SceneNode[] = [...scenes].sort((a, b) => a.id.localeCompare(b.id, 'en')).map((scene, index) => ({
    id: scene.id,
    position: { x: (index % 3) * 310, y: Math.floor(index / 3) * rowHeight },
    data: { scene, choose },
    type: 'scene',
    ...(measurements[scene.id] && { measured: measurements[scene.id] }),
    selected: scene.id === selected,
  }));
  const edges: Edge[] = scenes.flatMap((scene) => [
    ...scene.entrances.map((entrance) => ({ ...entrance, sourceHandle: 'scene' })),
    ...scene.hotspots.map((hotspot) => ({ ...hotspot, sourceHandle: `hotspot:${hotspot.id}` })),
  ].flatMap(({ id, destinationSceneId, label, sourceHandle }) => {
    if (!destinationSceneId || !scenes.some(({ id }) => id === destinationSceneId)) return [];
    return [{ id: `${scene.id}/${sourceHandle}/${id}`, source: scene.id, sourceHandle, target: destinationSceneId,
      targetHandle: 'entrance', label: sourceHandle === 'scene' ? label : undefined }];
  }));

  async function mutate(route: string, payload: object) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const result = await studioPost(route, { gameId, ...payload });
      const { scenes } = await result.json() as { scenes: SceneManifest };
      onSave(scenes);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update scene flow.');
    } finally {
      setPending(false);
    }
  }

  function connect({ source, target, sourceHandle }: Connection) {
    if (source === target) return;
    void mutate('connect-scenes', {
      sceneId: source, targetId: target,
      ...(sourceHandle?.startsWith('hotspot:') ? { hotspotId: sourceHandle.slice(8) } : {}),
    });
  }

  // Keep nodes visible while their selection or scene data changes.
  const rememberMeasurements: OnNodesChange<SceneNode> = (changes) => {
    const sizes = Array.from(changes).flatMap((change) => change.type === 'dimensions' && change.dimensions
      ? [[change.id, change.dimensions] as const] : []);
    if (sizes.length) setMeasurements((previous) => ({ ...previous, ...Object.fromEntries(sizes) }));
  };

  return <section className="scene-graph" aria-label="Scene graph" ref={graph}>
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} style={{ visibility: ready ? undefined : 'hidden' }}
      onNodeClick={(_, node) => choose(node.id)}
      onNodeDoubleClick={(event, node) => {
        if (event.target instanceof Element && event.target.closest('button, .react-flow__handle')) return;
        openCanvas(node.id);
      }}
      onInit={(instance) => {
        flow.current = instance;
        setZoom(instance.getViewport().zoom);
        setInitialized(true);
      }}
      onViewportChange={(viewport) => setZoom(viewport.zoom)}
      onNodesChange={rememberMeasurements} onConnect={connect} nodesDraggable={false}
      panOnDrag={[0]} fitView={!savedCamera} fitViewOptions={{ maxZoom: 1.05 }}
      {...(savedCamera && { defaultViewport: savedCamera.viewport })}
      proOptions={{ hideAttribution: true }}
      minZoom={0.25} maxZoom={4} zoomOnScroll zoomOnDoubleClick={false}>
      <Background />
    </ReactFlow>
    <div className="flow-actions">
      <Button variant="outline" onClick={async () => {
        if (document.fullscreenElement === graph.current) await document.exitFullscreen();
        addScene();
      }}><Plus aria-hidden="true" />Add scene</Button>
      {error && <p className="problem" role="alert">{error}</p>}
    </div>
    <ViewportControls label="Flow" target={graph} zoom={zoom} canZoomOut={zoom > 0.25}
      canZoomIn={zoom < 4} canFit={nodes.length > 0}
      zoomIn={() => void flow.current?.zoomIn()} zoomOut={() => void flow.current?.zoomOut()} reset={() => void flow.current?.zoomTo(1)}
      fit={() => void flow.current?.fitView({ maxZoom: 1.05 })} />
    {!ready && <FlowLoading />}
  </section>;
}
