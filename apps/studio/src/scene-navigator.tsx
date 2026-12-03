import { useState, type DragEvent } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import type { SceneManifest } from '@aigdk/schemas';
import { ChevronRight, Copy, Folder, Image } from './studio-icons.tsx';
import { Button } from './button.tsx';
import { studioPost } from './studio-api.ts';
import { Badge, ErrorAlert } from './studio-feedback.tsx';
import { RecordContextMenu } from './record-context-menu.tsx';

type Scene = SceneManifest[number];
type Destination = { group: string | null; anchorId?: string; edge?: 'before' | 'after' };
const sceneDragType = 'application/x-aigdk-scene';

function rowEdge(event: DragEvent, row: Element) {
  const bounds = row.getBoundingClientRect();
  return event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
}

export function SceneNavigator({ gameId, scenes, selected, selectedVariant, onSelect, onSave, remove }: {
  gameId: string;
  scenes: SceneManifest;
  selected: string | undefined;
  selectedVariant: string | undefined;
  onSelect: (id: string, variant?: string | null) => void;
  onSave: (scenes: SceneManifest) => void;
  remove: (scene: Scene, variant?: NonNullable<Scene['variants']>[number]) => void;
}) {
  const [drag, setDrag] = useState<{ scene: Scene; group: boolean }>();
  const dragged = drag?.scene;
  const movingGroup = drag?.group === true;
  const [target, setTarget] = useState<Destination>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const groups = new Map<string, SceneManifest>();
  const rootScenes: SceneManifest = [];
  const tree: (Scene | string)[] = [];
  for (const scene of scenes) {
    if (scene.group === undefined) {
      rootScenes.push(scene);
      tree.push(scene);
      continue;
    }
    const siblings = groups.get(scene.group);
    if (siblings) siblings.push(scene);
    else {
      groups.set(scene.group, [scene]);
      tree.push(scene.group);
    }
  }

  async function organize(scene: Scene, destination: Destination, restoreFocus = false, moveGroup = false) {
    if (pending) return;
    setPending(true);
    setError('');
    setNotice('');
    try {
      const { group } = destination;
      const response = await studioPost('organize-scene', {
        gameId, sceneId: scene.id, previousGroup: scene.group ?? null, ...destination, ...(moveGroup && { moveGroup }),
      });
      onSave((await response.json() as { scenes: SceneManifest }).scenes);
      setCollapsedGroups((current) => current.filter((name) => name !== group));
      setNotice((moveGroup ? scene.group : scene.title) + ' moved ' + (group === null ? 'at the root.' : 'in ' + group + '.'));
      if (restoreFocus) requestAnimationFrame(() => document.getElementById('scene-row-' + scene.id)?.focus({ preventScroll: true }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the scene order.');
    } finally { setPending(false); }
  }

  function endDrag() {
    setDrag(undefined);
    setTarget(undefined);
  }

  function startDrag(event: DragEvent, scene: Scene, group = false) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(sceneDragType, scene.id);
    setError('');
    setDrag({ scene, group });
  }

  function dropEvents<E extends HTMLElement>(resolve: (event: DragEvent<E>) => Destination | undefined, siblings?: SceneManifest) {
    return {
      onDragOver(event: DragEvent<E>) {
        if (!dragged || pending || !event.dataTransfer.types.includes(sceneDragType)) return;
        const destination = resolve(event);
        if (!destination || destination.anchorId === dragged.id) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setTarget((current) => current?.group === destination.group && current?.anchorId === destination.anchorId &&
          current?.edge === destination.edge ? current : destination);
      },
      onDrop(event: DragEvent<E>) {
        if (!dragged || pending || event.dataTransfer.getData(sceneDragType) !== dragged.id) return;
        const destination = resolve(event);
        if (!destination || destination.anchorId === dragged.id) return;
        event.preventDefault();
        endDrag();
        const last = movingGroup ? undefined : siblings?.filter(({ id }) => id !== dragged.id).at(-1);
        void organize(dragged, last ? { ...destination, anchorId: last.id, edge: 'after' } : destination, false, movingGroup);
      },
    };
  }

  function renderScene(scene: Scene, index: number, siblings: SceneManifest) {
    return <SceneRow key={scene.id} scene={scene} selected={selected === scene.id} variant={selectedVariant}
      choose={(variant) => onSelect(scene.id, variant)} draggable={!pending} dragging={!movingGroup && dragged?.id === scene.id}
      dropEdge={target?.anchorId === scene.id && (!movingGroup || scene.group === undefined) ? target.edge : undefined}
      dropEvents={dropEvents<HTMLLIElement>((event) => {
        if (movingGroup && scene.group !== undefined) return;
        const heading = event.currentTarget.querySelector('[data-scene-drag]')!;
        return { group: scene.group ?? null, anchorId: scene.id, edge: rowEdge(event, heading) };
      })}
      startDrag={(event) => startDrag(event, scene)}
      endDrag={endDrag}
      remove={(variant) => remove(scene, variant)}
      reorder={(offset) => {
        const sibling = siblings[index + offset];
        if (sibling) void organize(scene, { group: scene.group ?? null, anchorId: sibling.id, edge: offset === -1 ? 'before' : 'after' }, true);
      }} />;
  }

  if (!scenes.length) return <p className="rail-empty notice">No scenes yet.</p>;
  return <nav className="sidebar-navigator scene-navigator" aria-label="Scene navigator"
    onDragOver={(event) => { if (!event.defaultPrevented) setTarget(undefined); }}
    onDragLeave={(event) => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setTarget(undefined);
    }}>
    <span role="status" className="sr-only">{notice}</span>
    {error && <ErrorAlert className="mb-2">{error}</ErrorAlert>}
    {dragged && (['before', 'after'] as const).map((edge) =>
      <div key={edge} className="scene-root-drop" data-edge={edge}
        data-drop-active={target?.group === null && !target.anchorId && target.edge === edge || undefined}
        {...dropEvents(() => ({ group: null, edge }))} />)}
    <ul>{tree.map((item) => {
      if (typeof item !== 'string') return renderScene(item, rootScenes.indexOf(item), rootScenes);
      const name = item;
      const records = groups.get(name)!;
      const first = records[0]!;
      return <li key={'group:' + name} className="scene-drop-row"
        data-drop-edge={movingGroup && target?.anchorId === first.id ? target.edge : undefined}
        data-scene-dragging={movingGroup && dragged?.group === name || undefined}>
        <Collapsible.Root open={!collapsedGroups.includes(name)} data-slot="collapsible"
          onOpenChange={(open) => setCollapsedGroups((current) => open ? current.filter((group) => group !== name) : [...current, name])}>
          <Collapsible.Trigger className="sidebar-row sidebar-group" data-slot="collapsible-trigger"
            draggable={!pending} onDragStart={(event) => startDrag(event, first, true)} onDragEnd={endDrag}
            data-drop-active={target?.group === name && !target.anchorId || undefined}
            {...dropEvents((event: DragEvent<HTMLButtonElement>) => movingGroup
              ? { group: null, anchorId: first.id, edge: rowEdge(event, event.currentTarget) }
              : { group: name }, records)}>
            <ChevronRight className="sidebar-chevron" aria-hidden="true" />
            <Folder aria-hidden="true" />
            <span className="sidebar-label" title={name}>{name}</span>
            <Badge variant="ghost" className="sidebar-count">{records.length}</Badge>
          </Collapsible.Trigger>
          <Collapsible.Panel data-slot="collapsible-content">
            <ul className="sidebar-branch" aria-label={name}>{records.map(renderScene)}</ul>
          </Collapsible.Panel>
        </Collapsible.Root>
      </li>;
    })}</ul>
  </nav>;
}

function SceneRow({ scene, selected, variant, draggable, dragging, dropEdge, dropEvents, startDrag, endDrag, choose, reorder, remove }: {
  scene: Scene;
  selected: boolean;
  variant: string | undefined;
  draggable: boolean;
  dragging: boolean;
  dropEdge: Destination['edge'];
  dropEvents: { onDragOver: (event: DragEvent<HTMLLIElement>) => void; onDrop: (event: DragEvent<HTMLLIElement>) => void };
  startDrag: (event: DragEvent<HTMLButtonElement>) => void;
  endDrag: () => void;
  choose: (variant?: string | null) => void;
  reorder: (offset: -1 | 1) => void;
  remove: (variant?: NonNullable<Scene['variants']>[number]) => void;
}) {
  const variants = scene.variants;
  const [variantsOpen, setVariantsOpen] = useState(selected);
  const hasVariants = Boolean(variants?.length);
  const button = <Button variant="ghost" size="sm" className="sidebar-row" title={scene.title}
      onClick={hasVariants ? undefined : () => choose()}
      id={'scene-row-' + scene.id} draggable={draggable} data-scene-drag
      onDragStart={startDrag} onDragEnd={endDrag} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      onKeyDown={(event) => {
        if (!draggable || !event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
        event.preventDefault();
        reorder(event.key === 'ArrowUp' ? -1 : 1);
      }}
      aria-current={selected && (!hasVariants || !variantsOpen) ? 'true' : undefined}>
      {hasVariants && <ChevronRight className="sidebar-chevron" aria-hidden="true" />}
      <Image aria-hidden="true" /><span className="sidebar-label">{scene.title}</span>
    </Button>;
  const heading = <RecordContextMenu label="Delete scene" remove={() => remove()}>
    {hasVariants ? <Collapsible.Trigger render={button} /> : button}
  </RecordContextMenu>;
  return <li className="scene-drop-row" data-drop-edge={dropEdge} data-scene-dragging={dragging || undefined} {...dropEvents}>
    {variants?.length ? <Collapsible.Root open={variantsOpen} onOpenChange={setVariantsOpen}>
    {heading}
    <Collapsible.Panel>
      <ul className="sidebar-branch">
        {[{ id: null, label: 'Default' }, ...variants].map(({ id, label }) => {
          const Icon = id === null ? Image : Copy;
          const button = <Button variant="ghost" size="sm" className="sidebar-row" title={label} onClick={() => choose(id)}
              aria-current={selected && (variant ?? null) === id ? 'true' : undefined}>
              <Icon aria-hidden="true" /><span className="sidebar-label">{label}</span>
            </Button>;
          const record = variants.find((entry) => entry.id === id);
          return <li key={id ?? 'default'}>
            {record ? <RecordContextMenu label="Delete variant" remove={() => remove(record)}>{button}</RecordContextMenu> : button}
          </li>;
        })}
      </ul>
    </Collapsible.Panel>
  </Collapsible.Root> : heading}</li>;
}
