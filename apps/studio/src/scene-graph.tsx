import { useRef, useState } from 'react';
import { Background, Handle, Position, ReactFlow, type Connection, type Edge, type Node, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import { Plus } from 'lucide-react';
import type { SceneManifest } from '@aigdk/schemas';
import { Button } from './button.tsx';
import { studioPost } from './studio-api.ts';
import { ViewportControls } from './viewport-controls.tsx';
import '@xyflow/react/dist/style.css';

type SceneNode = Node<{
  scene: SceneManifest[number];
  choose: (id: string, hotspot?: string) => void;
}, 'scene'>;

function SceneCard({ data: { scene, choose } }: NodeProps<SceneNode>) {
  return <article className="flow-scene-card">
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

export function SceneGraph({ gameId, scenes, selected, choose, onSave, addScene }: {
  gameId: string;
  scenes: SceneManifest;
  selected?: string | undefined;
  choose: (id: string, hotspot?: string) => void;
  onSave: (scenes: SceneManifest) => void;
  addScene: () => void;
}) {
  const [zoom, setZoom] = useState(1);
  const graph = useRef<HTMLElement>(null);
  const flow = useRef<ReactFlowInstance<SceneNode, Edge>>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const nodes: SceneNode[] = scenes.map((scene, index) => ({
    id: scene.id,
    position: { x: (index % 3) * 310, y: Math.floor(index / 3) * (220 + Math.max(...scenes.map((record) => record.hotspots.length)) * 30) },
    data: { scene, choose },
    type: 'scene',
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

  return <>
      <section className="scene-graph" aria-label="Scene graph" ref={graph}>
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodeClick={(_, node) => choose(node.id)}
          onInit={(instance) => { flow.current = instance; setZoom(instance.getViewport().zoom); }}
          onViewportChange={(viewport) => setZoom(viewport.zoom)}
          onConnect={connect} nodesDraggable={false} panOnDrag={[0]} fitView fitViewOptions={{ maxZoom: 1.05 }} minZoom={0.25} maxZoom={4} zoomOnScroll>
          <Background gap={20} />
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
      </section>
  </>;
}
