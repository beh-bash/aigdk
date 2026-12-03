import { useState, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import type { ContentRecord } from '@aigdk/schemas';
import { Box, ChevronRight, Folder, LayoutPanelLeft, MediaLibrary, Plus, Search } from './studio-icons.tsx';
import { Button } from './button.tsx';
import { Input } from './form-controls.tsx';
import { IconButton } from './icon-button.tsx';
import { contentKinds, contentLabels, contentSingular } from './content-kinds.ts';
import { RecordContextMenu } from './record-context-menu.tsx';

type Kind = ContentRecord['kind'];

export function StudioExplorer({ catalog, selected, activeKind, selectedAsset, pick, browse, create, remove, scenes, assets, matchesScenes, matchesAssets,
  browseScenes, sceneActions, assetActions }: {
  catalog: ContentRecord[] | null;
  selected: string | undefined;
  activeKind: Kind | undefined;
  selectedAsset: string | undefined;
  pick: (record: ContentRecord) => void;
  browse: (kind: Kind) => void;
  create: (kind: Kind) => void;
  remove: (record: ContentRecord) => void;
  scenes: (query: string) => ReactNode;
  assets: (query: string) => ReactNode;
  matchesScenes: (query: string) => boolean;
  matchesAssets: (query: string) => boolean;
  browseScenes: () => void;
  sceneActions: ReactNode;
  assetActions: ReactNode;
}) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase();
  const showScenes = !query || matchesScenes(query);
  const showAssets = !query || matchesAssets(query);
  const byKind = contentKinds.map((kind) => ({
    kind, label: contentLabels[kind], records: (catalog ?? []).filter((record) => record.kind === kind &&
      (!query || [record.title, record.id, contentLabels[kind]].some((value) => value.toLocaleLowerCase().includes(query)))),
  }));
  const showContent = !query || byKind.some(({ records }) => records.length);
  const hasResults = showScenes || showAssets || showContent;
  return <nav aria-label="Game Explorer">
    <div className="relative mx-2 mt-2">
      <Search aria-hidden="true" size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" aria-label="Search Explorer" placeholder="Search Explorer" className="ps-8" value={search}
        onChange={(event) => setSearch(event.currentTarget.value)} />
    </div>
    <ul className="sidebar-navigator explorer-sections">
      <ExplorerBranch label="Scenes" icon={LayoutPanelLeft} initiallyOpen searchOpen={!!query} hidden={!showScenes}
        onBrowse={browseScenes} action={sceneActions} alwaysShowAction>{scenes(query)}</ExplorerBranch>
      <ExplorerBranch label="Game Content" icon={Box} searchOpen={!!query} hidden={!showContent} reveal={activeKind}>
        <ul className="sidebar-branch">
        {byKind.map(({ kind, label, records }) => <ExplorerBranch key={kind} label={label} icon={Folder}
          searchOpen={!!query} hidden={!!query && !records.length}
          reveal={activeKind === kind ? selected ?? kind : undefined}
          current={activeKind === kind && selected === undefined}
          onBrowse={() => browse(kind)}
          action={<IconButton label={'New ' + contentSingular[kind]} size="icon-sm" side="bottom" onClick={() => create(kind)}>
            <Plus aria-hidden="true" />
          </IconButton>}>
          <ul className="sidebar-branch">{records.map((record) => <li key={record.id}>
            <RecordContextMenu label={'Delete ' + contentSingular[kind]} remove={() => remove(record)}>
              <Button variant="ghost" size="sm" className="sidebar-row" title={record.title}
                aria-current={selected === record.id ? 'true' : undefined} onClick={() => pick(record)}>
                <span className="sidebar-label">{record.title}</span>
              </Button>
            </RecordContextMenu>
          </li>)}
          </ul>
        </ExplorerBranch>)}
        </ul>
      </ExplorerBranch>
      <ExplorerBranch label="Assets" icon={MediaLibrary} searchOpen={!!query} hidden={!showAssets} reveal={selectedAsset}
        action={assetActions} alwaysShowAction>{assets(query)}</ExplorerBranch>
    </ul>
    {query && !hasResults && <p className="rail-empty notice" role="status">No matching records.</p>}
  </nav>;
}

function ExplorerBranch({ label, icon: Icon, children, initiallyOpen = false, searchOpen, hidden, reveal, current, onBrowse, action, alwaysShowAction }: {
  label: string;
  icon: typeof Folder;
  children: ReactNode;
  initiallyOpen?: boolean;
  searchOpen: boolean;
  hidden: boolean;
  reveal?: string | undefined;
  current?: boolean;
  onBrowse?: () => void;
  action?: ReactNode;
  alwaysShowAction?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen || !!reveal);
  const [previous, setPrevious] = useState(reveal);
  if (previous !== reveal) {
    setPrevious(reveal);
    if (reveal) setOpen(true);
  }
  return <li hidden={hidden}>
    <Collapsible.Root open={searchOpen || open} onOpenChange={(next) => { if (!searchOpen) setOpen(next); }}>
      <div className="flex items-center">
        <Collapsible.Trigger className="sidebar-row sidebar-group" aria-current={current ? 'page' : undefined} onClick={onBrowse}>
          <ChevronRight className="sidebar-chevron" aria-hidden="true" /><Icon aria-hidden="true" />
          <span className="sidebar-label">{label}</span>
        </Collapsible.Trigger>
        {(alwaysShowAction || open || searchOpen) && action}
      </div>
      <Collapsible.Panel keepMounted>{children}</Collapsible.Panel>
    </Collapsible.Root>
  </li>;
}
