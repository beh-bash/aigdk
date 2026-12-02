import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { Background, BaseEdge, EdgeLabelRenderer, Handle, MarkerType, Position, ReactFlow, getSmoothStepPath,
  type Connection, type Edge, type EdgeProps, type Node, type NodeProps, type ReactFlowInstance, type Viewport } from '@xyflow/react';
import { Image, Plus } from './studio-icons.tsx';
import type { ContentCatalog, SceneManifest } from '@aigdk/schemas';
import { Button } from './button.tsx';
import { studioPost } from './studio-api.ts';
import { ErrorAlert, FlowLoading } from './studio-feedback.tsx';
import { SelectField } from './select.tsx';
import { arrangeFlow, layoutInput, readSceneRoutes, sceneCardHeight, sceneCardWidth, type FlowLayout, type SceneRoute } from './scene-flow-layout.ts';
import { ViewportControls } from './viewport-controls.tsx';
import '@xyflow/react/style.css';

type SceneNode = Node<{
  scene: SceneManifest[number];
  start: boolean;
  muted: boolean;
  preview?: string;
}, 'scene'>;

function SceneCard({ data: { scene, start, muted, preview }, selected }: NodeProps<SceneNode>) {
  const [failedPreview, setFailedPreview] = useState<string>();
  return <article className="flow-scene-card" data-selected={selected} data-muted={muted}
    title={scene.title} style={{ width: sceneCardWidth, height: sceneCardHeight }}>
    <Handle type="target" position={Position.Left} id="entrance" />
    <div className="flow-card-art">
      {preview && failedPreview !== preview ? <img src={preview} alt="" draggable={false} loading="lazy"
        onError={() => setFailedPreview(preview)} /> : <Image aria-hidden="true" size={22} />}
      {start && <span className="flow-start">Start</span>}
    </div>
    <header><strong className="truncate">{scene.title}</strong>{scene.group && <small className="truncate">{scene.group}</small>}</header>
    <Handle type="source" position={Position.Right} id="scene" />
  </article>;
}

const nodeTypes = { scene: SceneCard };
type RouteEdge = Edge<{
  route: SceneRoute;
  geometry: FlowLayout['edges'][string] | undefined;
  muted: boolean;
  showLabel: boolean;
  active: boolean;
  inspect: (route: SceneRoute) => void;
}, 'route'>;

function RouteLine({ id, data, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd }: EdgeProps<RouteEdge>) {
  const [path, x, y] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  if (!data) return null;
  const { route, geometry, muted, showLabel, active, inspect } = data;
  const position = geometry?.label ?? { x, y };
  return <>
    <BaseEdge id={id} path={geometry?.path || path} {...(markerEnd && { markerEnd })}
      style={{ stroke: active ? 'var(--accent)' : 'var(--muted)', opacity: muted ? .24 : 1, strokeWidth: active ? 2 : 1.5 }} />
    {showLabel && <EdgeLabelRenderer>
      <Button className="flow-route-label nodrag nopan" variant={active ? 'secondary' : 'outline'} size="xs"
        aria-label={'Inspect ' + route.label} title={route.label}
        style={{ transform: `translate(-50%, -50%) translate(${position.x}px, ${position.y}px)` }}
        onClick={(event) => { event.stopPropagation(); inspect(route); }}><span className="truncate">{route.label}</span></Button>
    </EdgeLabelRenderer>}
  </>;
}
const edgeTypes = { route: RouteLine };

export type SceneGraphHandle = { centerScene: (id: string) => void };
export type FlowCamera = { viewport: Viewport; sceneId: string | undefined };

function centerScene(instance: ReactFlowInstance<SceneNode, RouteEdge> | null, id: string) {
  if (!instance?.getNode(id)) return;
  const { x, y, width, height } = instance.getNodesBounds([id]);
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180;
  void instance.setCenter(x + width / 2, y + height / 2, { zoom: instance.getZoom(), duration });
}

export function SceneGraph({ ref, gameId, cameras, scenes, catalog, preview, startSceneId, selected, selectedRoute, choose, inspectRoute, openCanvas, onSave, addScene }: {
  ref: Ref<SceneGraphHandle>;
  gameId: string;
  cameras: Map<string, FlowCamera>;
  scenes: SceneManifest;
  catalog: ContentCatalog | null;
  preview: (scene: SceneManifest[number]) => string | undefined;
  startSceneId: string | undefined;
  selected?: string | undefined;
  selectedRoute: string | undefined;
  choose: (id: string) => void;
  inspectRoute: (route: SceneRoute) => void;
  openCanvas: (id: string) => void;
  onSave: (scenes: SceneManifest) => void;
  addScene: () => void;
}) {
  const [savedCamera] = useState(() => cameras.get(gameId));
  const [returnTarget, setReturnTarget] = useState(() => savedCamera && savedCamera.sceneId !== selected ? selected : undefined);
  const [zoom, setZoom] = useState(savedCamera?.viewport.zoom ?? 1);
  const [initialized, setInitialized] = useState(false);
  const graph = useRef<HTMLElement>(null);
  const flow = useRef<ReactFlowInstance<SceneNode, RouteEdge>>(null);
  const currentScene = useRef(selected);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [layout, setLayout] = useState<FlowLayout>();
  const [layoutError, setLayoutError] = useState(false);
  const [focus, setFocus] = useState(true);
  const [hoveredEdge, setHoveredEdge] = useState<string>();
  const [linkSource, setLinkSource] = useState<{ sceneId: string; hotspotId: string }>();
  const fitted = useRef(false);
  const routes = readSceneRoutes(scenes, catalog);
  const layoutKey = JSON.stringify(layoutInput(scenes, routes, startSceneId));
  const ready = initialized && (!!layout || layoutError);

  useEffect(() => {
    const request = new AbortController();
    void arrangeFlow(JSON.parse(layoutKey), request.signal).then((result) => {
      if (!request.signal.aborted) { setLayout(result); setLayoutError(false); }
    }, () => {
      if (!request.signal.aborted) { setLayout(undefined); setLayoutError(true); }
    });
    return () => request.abort();
  }, [layoutKey]);

  useLayoutEffect(() => {
    if (!ready || fitted.current || savedCamera) return;
    fitted.current = true;
    void flow.current?.fitView({ maxZoom: 1.05 });
  }, [ready, savedCamera]);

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
    if (ready) {
      centerScene(flow.current, returnTarget);
      setReturnTarget(undefined);
    }
  }, [ready, returnTarget, selected]);

  useImperativeHandle(ref, () => ({
    centerScene: (id) => centerScene(flow.current, id),
  }), []);

  const neighbors = new Set(routes.flatMap(({ source, target }) =>
    source === selected ? [target] : target === selected ? [source] : []));
  const linkScene = scenes.find(({ id }) => id === selected);
  const hotspotId = linkScene && linkSource?.sceneId === linkScene.id && linkScene.hotspots.some(({ id }) => id === linkSource.hotspotId)
    ? linkSource.hotspotId : '';
  const nodes: SceneNode[] = [...scenes].sort((a, b) => a.id.localeCompare(b.id, 'en')).map((scene, index) => {
    const artwork = preview(scene);
    return {
      id: scene.id,
      position: layout?.nodes[scene.id] ?? { x: (index % 3) * 330, y: Math.floor(index / 3) * 215 },
      data: { scene, start: scene.id === startSceneId, muted: focus && !!selected && scene.id !== selected && !neighbors.has(scene.id),
        ...(artwork && { preview: artwork }) },
      type: 'scene',
      width: sceneCardWidth, height: sceneCardHeight,
      selected: scene.id === selected,
    };
  });
  const edges: RouteEdge[] = routes.map((route) => {
    const related = route.source === selected || route.target === selected;
    const active = selectedRoute === route.id || (focus && related);
    return { id: route.id, source: route.source, target: route.target, sourceHandle: 'scene', targetHandle: 'entrance',
      type: 'route', zIndex: active ? 1 : 0, selected: selectedRoute === route.id, ariaLabel: route.label,
      markerEnd: { type: MarkerType.ArrowClosed, width: 15, height: 15, color: active ? 'var(--accent)' : 'var(--muted)' },
      data: { route, geometry: layout?.edges[route.id], active, muted: focus && !!selected && !related,
        showLabel: active || hoveredEdge === route.id, inspect: inspectRoute } };
  });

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

  function connect({ source, target }: Connection) {
    if (source === target) return;
    void mutate('connect-scenes', {
      sceneId: source, targetId: target,
      ...(source === selected && hotspotId ? { hotspotId } : {}),
    });
  }

  return <section className="scene-graph" aria-label="Scene graph" ref={graph}>
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} style={{ visibility: ready ? undefined : 'hidden' }}
      onNodeClick={(_, node) => choose(node.id)}
      onEdgeClick={(_, edge) => { if (edge.data) inspectRoute(edge.data.route); }}
      onEdgeMouseEnter={(_, edge) => setHoveredEdge(edge.id)}
      onEdgeMouseLeave={() => setHoveredEdge(undefined)}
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
      onConnect={connect} nodesDraggable={false}
      panOnDrag={[0]}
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
      <Button variant={focus ? 'secondary' : 'outline'} aria-pressed={focus} onClick={() => setFocus(!focus)}>Focus routes</Button>
      {linkScene && linkScene.hotspots.length > 0 && <div className="flow-link-source">
        <SelectField label="Link from selected scene" value={hotspotId} options={[{ value: '', label: 'Scene entrance' },
          ...linkScene.hotspots.map(({ id, label }) => ({ value: id, label }))]}
          onValueChange={(id) => setLinkSource(id ? { sceneId: linkScene.id, hotspotId: id } : undefined)} />
      </div>}
      {error && <ErrorAlert>{error}</ErrorAlert>}
      {layoutError && <ErrorAlert>Automatic layout failed. Showing a grid layout.</ErrorAlert>}
    </div>
    <ViewportControls label="Flow" target={graph} zoom={zoom} canZoomOut={zoom > 0.25}
      canZoomIn={zoom < 4} canFit={nodes.length > 0}
      zoomIn={() => void flow.current?.zoomIn()} zoomOut={() => void flow.current?.zoomOut()} reset={() => void flow.current?.zoomTo(1)}
      fit={() => void flow.current?.fitView({ maxZoom: 1.05 })} />
    {!ready && <FlowLoading />}
  </section>;
}
