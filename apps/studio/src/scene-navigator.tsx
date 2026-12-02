import { useState } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { Menu } from '@base-ui/react/menu';
import type { SceneManifest } from '@aigdk/schemas';
import { ArrowDown, ArrowUp, ChevronRight, Copy, Ellipsis, Folder, Image } from './studio-icons.tsx';
import { Button } from './button.tsx';
import { IconButton } from './icon-button.tsx';
import { SceneGroupField } from './scene-group-field.tsx';
import { StudioDialog } from './studio-dialog.tsx';
import { studioPost } from './studio-api.ts';
import { Badge, ErrorAlert, Spinner } from './studio-feedback.tsx';

type Scene = SceneManifest[number];

export function SceneNavigator({ gameId, scenes, selected, selectedVariant, onSelect, onSave }: {
  gameId: string;
  scenes: SceneManifest;
  selected: string | undefined;
  selectedVariant: string | undefined;
  onSelect: (id: string, variant?: string | null) => void;
  onSave: (scenes: SceneManifest) => void;
}) {
  const [move, setMove] = useState<{ scene: Scene; group: string | undefined }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const groups = new Map<string, SceneManifest>();
  const rootScenes: SceneManifest = [];
  for (const scene of scenes) {
    if (scene.group === undefined) { rootScenes.push(scene); continue; }
    const siblings = groups.get(scene.group);
    if (siblings) siblings.push(scene);
    else groups.set(scene.group, [scene]);
  }

  async function organize(scene: Scene, change: { group: string | null } | { siblingId: string; direction: 'up' | 'down' }) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const response = await studioPost('organize-scene', { gameId, sceneId: scene.id, previousGroup: scene.group ?? null, ...change });
      onSave((await response.json() as { scenes: SceneManifest }).scenes);
      setMove(undefined);
      if ('group' in change) {
        setCollapsedGroups((current) => current.filter((name) => name !== change.group));
        requestAnimationFrame(() => document.getElementById('scene-actions-' + scene.id)?.focus({ preventScroll: true }));
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not organize the scene.');
    } finally { setPending(false); }
  }

  function renderScene(scene: Scene, index: number, siblings: SceneManifest) {
    return <SceneRow key={scene.id} scene={scene} selected={selected === scene.id} variant={selectedVariant}
      choose={(variant) => onSelect(scene.id, variant)} pending={pending}
      canMoveUp={index > 0} canMoveDown={index < siblings.length - 1}
      openMove={() => { setError(''); setMove({ scene, group: scene.group }); }}
      reorder={(offset) => {
        const sibling = siblings[index + offset];
        if (sibling) void organize(scene, { siblingId: sibling.id, direction: offset === -1 ? 'up' : 'down' });
      }} />;
  }

  if (!scenes.length) return <p className="rail-empty notice">No scenes yet.</p>;
  return <nav className="sidebar-navigator" aria-label="Scene navigator">
    {error && !move && <ErrorAlert className="mb-2">{error}</ErrorAlert>}
    {rootScenes.length > 0 && <ul aria-label="Root scenes">{rootScenes.map(renderScene)}</ul>}
    {Array.from(groups, ([name, records]) => (
      <Collapsible.Root key={name} open={!collapsedGroups.includes(name)} data-slot="collapsible"
        onOpenChange={(open) => setCollapsedGroups((current) => open ? current.filter((group) => group !== name) : [...current, name])}>
        <Collapsible.Trigger className="sidebar-row sidebar-group" data-slot="collapsible-trigger">
          <ChevronRight className="sidebar-chevron" aria-hidden="true" />
          <Folder aria-hidden="true" />
          <span className="sidebar-label" title={name}>{name}</span>
          <Badge variant="ghost" className="sidebar-count">{records.length}</Badge>
        </Collapsible.Trigger>
        <Collapsible.Panel data-slot="collapsible-content">
          <ul className="sidebar-branch" aria-label={name}>{records.map(renderScene)}</ul>
        </Collapsible.Panel>
      </Collapsible.Root>
    ))}
    {move && <StudioDialog open title="Move scene" description={move.scene.title}
      onOpenChange={(open) => {
        if (!open && !pending) { setMove(undefined); setError(''); }
      }}>
      <form className="grid gap-3" onSubmit={(event) => {
        event.preventDefault();
        void organize(move.scene, { group: move.group?.trim() || null });
      }}>
        <SceneGroupField scenes={scenes} value={move.group} disabled={pending}
          onChange={(group) => { setMove({ ...move, group }); setError(''); }} />
        {error && <ErrorAlert>{error}</ErrorAlert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={pending} onClick={() => { setMove(undefined); setError(''); }}>Cancel</Button>
          <Button type="submit" disabled={pending || (move.group?.trim() || undefined) === move.scene.group}>
            {pending && <Spinner />}{pending ? 'Moving…' : 'Move scene'}
          </Button>
        </div>
      </form>
    </StudioDialog>}
  </nav>;
}

function SceneRow({ scene, selected, variant, pending, canMoveUp, canMoveDown, choose, openMove, reorder }: {
  scene: Scene;
  selected: boolean;
  variant: string | undefined;
  pending: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  choose: (variant?: string | null) => void;
  openMove: () => void;
  reorder: (offset: -1 | 1) => void;
}) {
  const variants = scene.variants;
  const heading = <div className="scene-variant-heading">
    <Button variant="ghost" size="sm" className="sidebar-row" title={scene.title} onClick={() => choose()}
      aria-current={selected && !variants?.length ? 'true' : undefined}>
      <Image aria-hidden="true" /><span className="sidebar-label">{scene.title}</span>
    </Button>
    {!!variants?.length && <Collapsible.Trigger className="sidebar-row scene-variant-toggle"
      aria-label={`Variations for ${scene.title}`} title={`Variations for ${scene.title}`}>
      <ChevronRight className="sidebar-chevron" aria-hidden="true" />
    </Collapsible.Trigger>}
    <Menu.Root>
      <Menu.Trigger render={<IconButton id={'scene-actions-' + scene.id} label={`Actions for ${scene.title}`} size="icon-sm"
        disabled={pending}><Ellipsis aria-hidden="true" /></IconButton>} />
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="appearance-positioner">
          <Menu.Popup className="scene-actions-menu">
            <Menu.Item onClick={openMove}><Folder aria-hidden="true" />Move to…</Menu.Item>
            <Menu.Item disabled={!canMoveUp} onClick={() => reorder(-1)}><ArrowUp aria-hidden="true" />Move up</Menu.Item>
            <Menu.Item disabled={!canMoveDown} onClick={() => reorder(1)}><ArrowDown aria-hidden="true" />Move down</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  </div>;
  return <li>{variants?.length ? <Collapsible.Root defaultOpen={selected}>
    {heading}
    <Collapsible.Panel>
      <ul className="sidebar-branch">
        {[{ id: null, label: 'Default' }, ...variants].map(({ id, label }) => {
          const Icon = id === null ? Image : Copy;
          return <li key={id ?? 'default'}>
            <Button variant="ghost" size="sm" className="sidebar-row" title={label} onClick={() => choose(id)}
              aria-current={selected && (variant ?? null) === id ? 'true' : undefined}>
              <Icon aria-hidden="true" /><span className="sidebar-label">{label}</span>
            </Button>
          </li>;
        })}
      </ul>
    </Collapsible.Panel>
  </Collapsible.Root> : heading}</li>;
}
