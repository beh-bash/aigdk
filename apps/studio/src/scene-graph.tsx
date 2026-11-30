import { useState } from 'react';
import { Background, Controls, Handle, Position, ReactFlow, type Connection, type Edge, type Node, type NodeProps } from '@xyflow/react';
import type { SceneManifest } from '@aigdk/schemas';
import { Button } from './button.tsx';
import { CanvasMenu } from './canvas-menu.tsx';
import { studioPost } from './studio-api.ts';
import { StudioDialog } from './studio-dialog.tsx';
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

export function SceneGraph({ gameId, scenes, selected, choose, onSave, openCanvas }: {
  gameId: string;
  scenes: SceneManifest;
  selected?: string | undefined;
  choose: (id: string, hotspot?: string) => void;
  onSave: (scenes: SceneManifest) => void;
  openCanvas: () => void;
}) {
  const [newScene, setNewScene] = useState(false);
  const [context, setContext] = useState<string>();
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
      if (route === 'add-scene') setNewScene(false);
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
    <div className="flow-actions">
      <Button variant="outline" onClick={() => { setError(''); setNewScene(true); }}>Add scene</Button>
      <Button variant="outline" disabled={!selected} onClick={openCanvas}>Open selected canvas</Button>
      {error && !newScene && <p className="problem" role="alert">{error}</p>}
    </div>
    <CanvasMenu actions={[
      { label: 'Add scene', run: () => { setError(''); setNewScene(true); } },
      { label: 'Connect selected scene here', disabled: pending || !selected || !context || context === selected,
        run: () => void mutate('connect-scenes', { sceneId: selected, targetId: context }) },
    ]}>
      <section className="scene-graph" aria-label="Scene graph" onContextMenuCapture={(event) => {
        setContext((event.target as HTMLElement).closest('.react-flow__node')?.getAttribute('data-id') ?? undefined);
      }}>
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodeClick={(_, node) => choose(node.id)}
          onConnect={connect} nodesDraggable={false} fitView fitViewOptions={{ maxZoom: 1.05 }} zoomOnScroll>
          <Background gap={20} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </section>
    </CanvasMenu>
    <StudioDialog open={newScene} onOpenChange={setNewScene} title="Add scene">
      <form className="scene-inspector" onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void mutate('add-scene', { id: data.get('id'), title: data.get('title'), summary: data.get('summary') });
      }}>
        <label>Scene ID<input name="id" required maxLength={64} pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" /></label>
        <label>Title<input name="title" required /></label>
        <label>Summary<textarea name="summary" required rows={3} /></label>
        {error && <p role="alert" className="problem">{error}</p>}
        <Button disabled={pending} type="submit">Create scene</Button>
      </form>
    </StudioDialog>
  </>;
}
