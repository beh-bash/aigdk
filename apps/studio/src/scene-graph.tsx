import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import { Background, BaseEdge, EdgeLabelRenderer, Handle, MarkerType, Position, ReactFlow, ViewportPortal, getSmoothStepPath,
  type Connection, type Edge, type EdgeProps, type Node, type NodeProps, type ReactFlowInstance, type Viewport } from '@xyflow/react';
import { Folder, Image } from './studio-icons.tsx';
import type { ContentCatalog, SceneManifest } from '@aigdk/schemas';
import { Button } from './button.tsx';
import { ErrorAlert, FlowLoading } from './studio-feedback.tsx';
import type { SceneConnection } from './scene-connection-draft.tsx';
import { arrangeFlow, bundleSceneRoutes, fallbackFlow, layoutInput, readSceneRoutes, sceneCardHeight, sceneCardWidth, type FlowLayout, type SceneRouteBundle } from './scene-flow-layout.ts';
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
  label: string;
  geometry: FlowLayout['edges'][string] | undefined;
  muted: boolean;
  showLabel: boolean;
  active: boolean;
  draft?: true;
  inspect?: () => void;
}, 'route'>;

function RouteLine({ id, data, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerStart, markerEnd }: EdgeProps<RouteEdge>) {
  const [path, x, y] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  if (!data) return null;
  const { label, geometry, muted, showLabel, active, inspect, draft } = data;
  const position = geometry?.label ?? { x, y };
  return <>
    <BaseEdge id={id} path={geometry?.path || path} {...(markerStart && { markerStart })} {...(markerEnd && { markerEnd })}
      style={{ stroke: active ? 'var(--accent)' : 'var(--muted)', opacity: muted ? .24 : 1, strokeWidth: active ? 2 : 1.5,
        ...(draft && { strokeDasharray: '6 5' }) }} />
    {showLabel && <EdgeLabelRenderer>
      <Button className="flow-route-label nodrag nopan" variant={active ? 'secondary' : 'outline'} size="xs"
        aria-label={'Inspect ' + label} title={label}
        style={{ transform: `translate(-50%, -50%) translate(${position.x}px, ${position.y}px)` }}
        onClick={(event) => { event.stopPropagation(); inspect?.(); }}><span className="truncate">{label}</span></Button>
    </EdgeLabelRenderer>}
  </>;
}
const edgeTypes = { route: RouteLine };

export type SceneGraphHandle = { centerScene: (id: string) => void };
export type FlowCamera = { viewport: Viewport; sceneId: string | undefined };
export type FlowLayoutEntry = { key: string; layout: FlowLayout };

function centerScene(instance: ReactFlowInstance<SceneNode, RouteEdge> | null, id: string) {
  if (!instance?.getNode(id)) return;
  const { x, y, width, height } = instance.getNodesBounds([id]);
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180;
  void instance.setCenter(x + width / 2, y + height / 2, { zoom: instance.getZoom(), duration });
}

export function SceneGraph({ ref, gameId, active, cameras, layouts, scenes, catalog, preview, startSceneId, selected, selectedBundle, relatedBundles, choose, inspectBundle, openCanvas, connection, proposeConnection }: {
  ref: Ref<SceneGraphHandle>;
  gameId: string;
  active: boolean;
  cameras: Map<string, FlowCamera>;
  layouts: Map<string, FlowLayoutEntry>;
  scenes: SceneManifest;
  catalog: ContentCatalog | null;
  preview: (scene: SceneManifest[number]) => string | undefined;
  startSceneId: string | undefined;
  selected?: string | undefined;
  selectedBundle: string | undefined;
  relatedBundles: ReadonlySet<string> | undefined;
  choose: (id: string) => void;
  inspectBundle: (bundle: SceneRouteBundle) => void;
  openCanvas: (id: string) => void;
  connection: SceneConnection | undefined;
  proposeConnection: (connection: SceneConnection) => void;
}) {
  const [savedCamera] = useState(() => cameras.get(gameId));
  const [zoom, setZoom] = useState(savedCamera?.viewport.zoom ?? 1);
  const [initialized, setInitialized] = useState(false);
  const graph = useRef<HTMLElement>(null);
  const flow = useRef<ReactFlowInstance<SceneNode, RouteEdge>>(null);
  const lastViewedScene = useRef(savedCamera?.sceneId);
  const wasActive = useRef(false);
  const [layout, setLayout] = useState(() => layouts.get(gameId)?.layout);
  const [layoutError, setLayoutError] = useState(false);
  const fitted = useRef(false);
  const bundles = useMemo(() => bundleSceneRoutes(readSceneRoutes(scenes, catalog), startSceneId), [scenes, catalog, startSceneId]);
  const layoutKey = useMemo(() => JSON.stringify(layoutInput(scenes, bundles, startSceneId)), [scenes, bundles, startSceneId]);
  const ready = initialized && !!layout;

  useEffect(() => {
    const cached = layouts.get(gameId);
    if (cached?.key === layoutKey) {
      setLayout(cached.layout);
      setLayoutError(false);
      return;
    }
    const request = new AbortController();
    const input = JSON.parse(layoutKey) as ReturnType<typeof layoutInput>;
    void arrangeFlow(input, request.signal).then((result) => {
      if (!request.signal.aborted) {
        layouts.set(gameId, { key: layoutKey, layout: result });
        setLayout(result);
        setLayoutError(false);
      }
    }, () => {
      if (!request.signal.aborted) { setLayout(fallbackFlow(input)); setLayoutError(true); }
    });
    return () => request.abort();
  }, [gameId, layoutKey, layouts]);

  useLayoutEffect(() => {
    if (!ready || fitted.current || savedCamera) return;
    fitted.current = true;
    void flow.current?.fitView({ maxZoom: 1.05 });
  }, [ready, savedCamera]);

  useLayoutEffect(() => () => {
    const viewport = flow.current?.getViewport();
    if (viewport) cameras.set(gameId, { viewport, sceneId: lastViewedScene.current });
  }, [cameras, gameId]);

  useLayoutEffect(() => {
    if (!active || !ready) {
      wasActive.current = false;
      return;
    }
    if (!wasActive.current && lastViewedScene.current && selected && lastViewedScene.current !== selected) {
      centerScene(flow.current, selected);
    }
    lastViewedScene.current = selected;
    wasActive.current = true;
  }, [active, ready, selected]);

  useImperativeHandle(ref, () => ({
    centerScene: (id) => centerScene(flow.current, id),
  }), []);

  const hasFocus = selectedBundle !== undefined || selected !== undefined;
  const focusedRoutes = useMemo(() => new Set(bundles.filter(({ id, source, target }) =>
    selectedBundle ? id === selectedBundle : relatedBundles ? relatedBundles.has(id) : source === selected || target === selected)),
  [bundles, selectedBundle, relatedBundles, selected]);
  // Keep the controlled graph data stable when only the visible pane changes.
  const nodes = useMemo<SceneNode[]>(() => {
    const focusedScenes = new Set([...focusedRoutes].flatMap(({ source, target }) => [source, target]));
    if (selected && !selectedBundle) focusedScenes.add(selected);
    return scenes.map((scene, index) => {
      const artwork = preview(scene);
      return {
        id: scene.id,
        position: layout?.nodes[scene.id] ?? { x: (index % 3) * 330, y: Math.floor(index / 3) * 215 },
        data: { scene, start: scene.id === startSceneId, muted: hasFocus && !focusedScenes.has(scene.id),
          ...(artwork && { preview: artwork }) },
        type: 'scene',
        width: sceneCardWidth, height: sceneCardHeight,
        selected: !selectedBundle && scene.id === selected,
      };
    });
  }, [focusedRoutes, hasFocus, layout, preview, scenes, selected, selectedBundle, startSceneId]);

  const showBundle = useCallback(async (bundle: SceneRouteBundle) => {
    if (document.fullscreenElement === graph.current) await document.exitFullscreen();
    inspectBundle(bundle);
  }, [inspectBundle]);
  const edges = useMemo(() => {
    const rendered = bundles.map<RouteEdge>((bundle) => {
      const active = focusedRoutes.has(bundle);
      const label = bundle.routes.length === 1 ? bundle.routes[0]!.label : bundle.routes.length + ' routes';
      const marker = { type: MarkerType.ArrowClosed, width: 15, height: 15, color: active ? 'var(--accent)' : 'var(--muted)' };
      const inspect = () => void showBundle(bundle);
      return { id: bundle.id, source: bundle.source, target: bundle.target, sourceHandle: 'scene', targetHandle: 'entrance',
        type: 'route', zIndex: active ? 1 : 0, selected: selectedBundle === bundle.id, ariaLabel: label,
        domAttributes: { onKeyDownCapture: (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          event.stopPropagation();
          inspect();
        } },
        markerEnd: marker, ...(bundle.twoWay && { markerStart: marker }),
        data: { label, geometry: layout?.edges[bundle.id], active, muted: hasFocus && !active,
          ...(bundle.routes.every(({ unplaced }) => unplaced) && { draft: true }),
          showLabel: active, inspect } };
    });
    if (connection) {
      const label = 'Proposed connection';
      rendered.push({ id: 'draft-connection', ...connection, sourceHandle: 'scene', targetHandle: 'entrance',
        type: 'route', zIndex: 2, selectable: false, focusable: false, ariaLabel: label,
        markerEnd: { type: MarkerType.ArrowClosed, width: 15, height: 15, color: 'var(--accent)' },
        data: { label, geometry: undefined, active: true, draft: true, muted: false, showLabel: false } });
    }
    return rendered;
  }, [bundles, connection, focusedRoutes, hasFocus, layout, selectedBundle, showBundle]);
  async function connect({ source, target }: Connection) {
    if (connection || source === target) return;
    if (document.fullscreenElement === graph.current) await document.exitFullscreen();
    proposeConnection({ source, target });
  }

  return <section className="scene-graph" aria-label="Scene graph" ref={graph}>
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} style={{ visibility: ready ? undefined : 'hidden' }}
      onNodeClick={(_, node) => choose(node.id)}
      onPaneClick={() => { if (selected) choose(selected); }}
      onEdgeClick={(_, edge) => edge.data?.inspect?.()}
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
      onConnect={(edge) => void connect(edge)} nodesDraggable={false} nodesConnectable={!connection} deleteKeyCode={null}
      panOnDrag={[1]}
      {...(savedCamera && { defaultViewport: savedCamera.viewport })}
      proOptions={{ hideAttribution: true }}
      minZoom={0.25} maxZoom={4} zoomOnScroll zoomOnDoubleClick={false}>
      <Background />
      <ViewportPortal>
        {layout?.groups.map(({ name, x, y, width, height }) =>
          <div key={name} className="flow-folder" style={{ left: x, top: y, width, height }}>
            <Folder aria-hidden="true" size={14} /><span className="truncate">{name}</span>
          </div>)}
      </ViewportPortal>
    </ReactFlow>
    {layoutError && <div className="flow-layout-error">
      <ErrorAlert>Automatic layout failed. Showing scenes in Explorer order.</ErrorAlert>
    </div>}
    <ViewportControls label="Flow" target={graph} zoom={zoom} canZoomOut={zoom > 0.25}
      canZoomIn={zoom < 4} canFit={nodes.length > 0}
      zoomIn={() => void flow.current?.zoomIn()} zoomOut={() => void flow.current?.zoomOut()} reset={() => void flow.current?.zoomTo(1)}
      fit={() => void flow.current?.fitView({ maxZoom: 1.05 })} />
    {!ready && <FlowLoading />}
  </section>;
}
