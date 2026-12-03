import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import type { SceneManifest } from '@aigdk/schemas';
import { Box, ChevronRight, Copy, Folder, Image, MousePointer } from './studio-icons.tsx';
import { Button } from './button.tsx';
import { studioPost } from './studio-api.ts';
import { Badge, ErrorAlert } from './studio-feedback.tsx';
import { RecordContextMenu } from './record-context-menu.tsx';
import type { SceneRouteBundle } from './scene-flow-layout.ts';

type Scene = SceneManifest[number];
type PlacedScenePart = { kind: 'hotspot' | 'entrance' | 'actor' | 'prop'; id: string; label: string };
export type ScenePart = PlacedScenePart
  | { kind: 'reference'; id: string; index: number; label: string };

function sceneParts(scene: Scene): PlacedScenePart[] {
  return [
    ...scene.hotspots.map(({ id, label }) => ({ kind: 'hotspot' as const, id, label })),
    ...scene.entrances.map(({ id, label }) => ({ kind: 'entrance' as const, id, label })),
    ...(scene.actors ?? []).map(({ id, label }) => ({ kind: 'actor' as const, id, label })),
    ...scene.props.map(({ id, label }) => ({ kind: 'prop' as const, id, label })),
  ];
}

function matches(query: string, ...names: (string | undefined)[]) {
  return names.some((name) => name?.toLocaleLowerCase().includes(query));
}

function sceneMatchesSearch(scene: Scene, query: string) {
  return matches(query, scene.title, scene.id, scene.group, ...(scene.variants ?? []).flatMap(({ id, label }) => [id, label]),
    ...sceneParts(scene).flatMap(({ id, label }) => [id, label]));
}
type Destination = { group: string | null; anchorId?: string; edge?: 'before' | 'after' };
const sceneDragType = 'application/x-aigdk-scene';

function rowEdge(event: DragEvent, row: Element) {
  const bounds = row.getBoundingClientRect();
  return event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
}

export function SceneNavigator({ gameId, scenes, selected, selectedVariant, selectedPart, inspectScene, connection, onSelect, onPart, onSave, remove, query = '' }: {
  gameId: string;
  scenes: SceneManifest;
  selected: string | undefined;
  selectedVariant: string | undefined;
  selectedPart: ScenePart | undefined;
  inspectScene: boolean;
  connection: SceneRouteBundle | undefined;
  onSelect: (id: string, variant?: string | null) => void;
  onPart: (sceneId: string, part: ScenePart) => void;
  onSave: (scenes: SceneManifest) => void;
  remove: (scene: Scene, variant?: NonNullable<Scene['variants']>[number]) => void;
  query?: string;
}) {
  const [drag, setDrag] = useState<{ scene: Scene; group: boolean }>();
  const dragged = drag?.scene;
  const movingGroup = drag?.group === true;
  const [target, setTarget] = useState<Destination>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const selectedGroup = scenes.find(({ id }) => id === selected)?.group;
  const sourceGroup = connection && scenes.find(({ id }) => id === connection.source)?.group;
  const targetGroup = connection && scenes.find(({ id }) => id === connection.target)?.group;
  useEffect(() => {
    const reveal = [selectedGroup, sourceGroup, targetGroup];
    setCollapsedGroups((current) => current.some((name) => reveal.includes(name))
      ? current.filter((name) => !reveal.includes(name)) : current);
  }, [selectedGroup, selected, selectedPart?.id, selectedPart?.kind, connection?.id, sourceGroup, targetGroup]);
  const groups = new Map<string, SceneManifest>();
  const rootScenes: SceneManifest = [];
  const tree: (Scene | string)[] = [];
  for (const scene of scenes) {
    if (query && !sceneMatchesSearch(scene, query)) continue;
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
    return <SceneRow key={scene.id} scene={scene} selected={selected === scene.id} variant={selectedVariant} part={selectedPart} inspectScene={inspectScene}
      connection={scene.id === connection?.source || scene.id === connection?.target ? connection : undefined}
      choose={(variant) => onSelect(scene.id, variant)} choosePart={(part) => onPart(scene.id, part)} query={query}
      draggable={!pending && !query} dragging={!movingGroup && dragged?.id === scene.id}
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
  if (!tree.length) return <p className="rail-empty notice">No matching scenes.</p>;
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
        <Collapsible.Root open={!!query || !collapsedGroups.includes(name)} data-slot="collapsible"
          onOpenChange={(open) => setCollapsedGroups((current) => open ? current.filter((group) => group !== name) : [...current, name])}>
          <Collapsible.Trigger className="sidebar-row sidebar-group" data-slot="collapsible-trigger"
            draggable={!pending && !query} data-scene-drag onDragStart={(event) => startDrag(event, first, true)} onDragEnd={endDrag}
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

function SceneItemsGroup({ label, icon: Icon, reveal, searching, initiallyOpen = false, children }: {
  label: string;
  icon: typeof Box;
  reveal: string | undefined;
  searching: boolean;
  initiallyOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initiallyOpen || !!reveal);
  const [previousReveal, setPreviousReveal] = useState(reveal);
  if (previousReveal !== reveal) {
    setPreviousReveal(reveal);
    if (reveal) setOpen(true);
  }
  return <li>
    <Collapsible.Root open={open || searching} onOpenChange={(next) => { if (!searching) setOpen(next); }}>
      <Collapsible.Trigger render={<Button variant="ghost" size="sm" className="sidebar-row" />}>
        <ChevronRight className="sidebar-chevron" aria-hidden="true" />
        <Icon aria-hidden="true" /><span className="sidebar-label">{label}</span>
      </Collapsible.Trigger>
      <Collapsible.Panel><ul className="sidebar-branch">{children}</ul></Collapsible.Panel>
    </Collapsible.Root>
  </li>;
}

function SceneRow({ scene, selected, variant, part, inspectScene, connection, draggable, dragging, dropEdge, dropEvents, startDrag, endDrag, choose, choosePart, query, reorder, remove }: {
  scene: Scene;
  selected: boolean;
  variant: string | undefined;
  part: ScenePart | undefined;
  inspectScene: boolean;
  connection: SceneRouteBundle | undefined;
  query: string;
  draggable: boolean;
  dragging: boolean;
  dropEdge: Destination['edge'];
  dropEvents: { onDragOver: (event: DragEvent<HTMLLIElement>) => void; onDrop: (event: DragEvent<HTMLLIElement>) => void };
  startDrag: (event: DragEvent<HTMLButtonElement>) => void;
  endDrag: () => void;
  choose: (variant?: string | null) => void;
  choosePart: (part: ScenePart) => void;
  reorder: (offset: -1 | 1) => void;
  remove: (variant?: NonNullable<Scene['variants']>[number]) => void;
}) {
  const variants = scene.variants ?? [];
  const parts = sceneParts(scene);
  const [variantsOpen, setVariantsOpen] = useState(selected);
  const reveal = connection?.id ?? (selected ? part ? part.kind + '/' + part.id : variant ?? 'scene' : undefined);
  const [previousReveal, setPreviousReveal] = useState(reveal);
  if (previousReveal !== reveal) {
    setPreviousReveal(reveal);
    if (reveal !== undefined) setVariantsOpen(true);
  }
  const hasChildren = variants.length > 0 || parts.length > 0;
  const expanded = variantsOpen || !!query;
  const matchesScene = !query || matches(query, scene.title, scene.id, scene.group);
  const looks = [{ id: null, label: variants.length ? 'Default' : 'Scene canvas' }, ...variants]
    .filter(({ id, label }) => matchesScene || matches(query, id ?? undefined, label))
    .map(({ id, label }) => {
      const Icon = id === null ? Image : Copy;
      const button = <Button variant="ghost" size="sm" className="sidebar-row" title={label} onClick={() => choose(id)}
          aria-current={selected && !inspectScene && !part && (variant ?? null) === id ? 'true' : undefined}>
        <Icon aria-hidden="true" /><span className="sidebar-label">{label}</span>
      </Button>;
      const record = variants.find((entry) => entry.id === id);
      return <li key={id ?? 'default'}>
        {record ? <RecordContextMenu label="Delete variant" remove={() => remove(record)}>{button}</RecordContextMenu> : button}
      </li>;
    });
  const visibleParts = parts.filter(({ id, label }) => matchesScene || matches(query, id, label));
  const relatedParts = new Set(connection?.routes.filter(({ source }) => source === scene.id)
    .map(({ kind, recordId }) => kind + '/' + recordId));
  const groups = [
    { label: 'Objects', icon: Box, entries: visibleParts.filter(({ kind }) => kind === 'actor' || kind === 'prop') },
    { label: 'Interactions', icon: MousePointer, entries: visibleParts.filter(({ kind }) => kind === 'hotspot' || kind === 'entrance') },
  ];
  const button = <Button variant="ghost" size="sm" className="sidebar-row" title={scene.title}
      onClick={hasChildren ? undefined : () => choose()}
      id={'scene-row-' + scene.id} draggable={draggable} data-scene-drag
      onDragStart={startDrag} onDragEnd={endDrag} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      onKeyDown={(event) => {
        if (!draggable || !event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
        event.preventDefault();
        reorder(event.key === 'ArrowUp' ? -1 : 1);
      }}
      data-route-related={connection ? '' : undefined}
      aria-current={selected && (inspectScene || !hasChildren || !expanded) ? 'true' : undefined}>
      {hasChildren && <ChevronRight className="sidebar-chevron" aria-hidden="true" />}
      <Image aria-hidden="true" /><span className="sidebar-label">{scene.title}</span>
    </Button>;
  const heading = <RecordContextMenu label="Delete scene" remove={() => remove()}>
    {hasChildren ? <Collapsible.Trigger render={button} /> : button}
  </RecordContextMenu>;
  return <li className="scene-drop-row" data-drop-edge={dropEdge} data-scene-dragging={dragging || undefined} {...dropEvents}>
    {hasChildren ? <Collapsible.Root open={expanded} onOpenChange={(open) => {
      if (query) return;
      setVariantsOpen(open);
      if (open && !selected) choose();
    }}>
    {heading}
    <Collapsible.Panel>
      <ul className="sidebar-branch">
        {looks.length > 0 && (variants.length ? <SceneItemsGroup label="Variations" icon={Copy} searching={!!query}
          initiallyOpen reveal={selected && !part && !inspectScene ? variant ?? 'default' : undefined}>{looks}</SceneItemsGroup> : looks)}
        {groups.filter(({ entries }) => entries.length > 0).map(({ label, icon: Icon, entries }) => {
          const current = selected && entries.find(({ kind, id }) => part?.kind === kind && part.id === id);
          const connected = entries.some(({ kind, id }) => relatedParts.has(kind + '/' + id));
          return <SceneItemsGroup key={label} label={label} icon={Icon} searching={!!query}
            reveal={connected ? connection?.id : current ? current.kind + '/' + current.id : undefined}>
            {entries.map((entry) => <li key={entry.kind + '/' + entry.id}>
              <Button variant="ghost" size="sm" className="sidebar-row" title={entry.label}
                data-route-related={relatedParts.has(entry.kind + '/' + entry.id) ? '' : undefined}
                aria-current={current === entry ? 'true' : undefined} onClick={() => choosePart(entry)}>
                <Icon aria-hidden="true" /><span className="sidebar-label">{entry.label}</span>
                {(entry.kind === 'entrance' || (entry.kind === 'hotspot' && scene.hotspots.some(({ id, bounds }) => id === entry.id && !bounds))) &&
                  <Badge variant="ghost" className="sidebar-count">Draft</Badge>}
              </Button>
            </li>)}
          </SceneItemsGroup>;
        })}
      </ul>
    </Collapsible.Panel>
  </Collapsible.Root> : heading}</li>;
}
