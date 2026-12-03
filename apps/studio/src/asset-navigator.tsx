import { Collapsible } from '@base-ui/react/collapsible';
import { Tabs } from '@base-ui/react/tabs';
import { ChevronRight, FileAudio, FileImage, Folder, Sparkles } from './studio-icons.tsx';
import { assetCategory, assetViews, type AssetView } from './asset-category.ts';
import { Button } from './button.tsx';
import { RecordContextMenu } from './record-context-menu.tsx';
import type { GameInspection } from './contracts.ts';

type Assets = NonNullable<GameInspection['assets']>;
export type AssetSelection = { id: string; path?: string | undefined };
type FileEntry = AssetSelection & { name: string; category: Exclude<AssetView, 'files'>; activeByDefault: boolean };
type Directory = { folders: Map<string, Directory>; files: FileEntry[] };
const viewInfo = {
  files: { label: 'Files', Icon: Folder, empty: 'No registered assets yet.' },
  image: { label: 'Images', Icon: FileImage, empty: 'No images yet.' },
  audio: { label: 'Audio', Icon: FileAudio, empty: 'No audio yet.' },
  icon: { label: 'Icons', Icon: Sparkles, empty: 'No icons yet.' },
};

function directory(): Directory {
  return { folders: new Map(), files: [] };
}

function buildTree(assets: Assets, view: AssetView): Directory {
  const root = directory();
  const paths = new Set<string>();
  for (const asset of assets) {
    const category = assetCategory(asset);
    if (view !== 'files' && category !== view) continue;
    const files = [...asset.sourceFiles, ...(asset.runtime ? [asset.runtime] : [])];
    if (!files.length) root.files.push({ id: asset.id, name: assetTitle(asset), category, activeByDefault: true });
    for (const path of files) {
      const key = `${asset.id}/${path}`;
      if (paths.has(key)) continue;
      paths.add(key);
      const displayPath = view === 'files' ? path : path.replace(/^assets\/masters\/(?:(?:images|audio|icons)\/)?/, '');
      const segments = displayPath.split('/');
      const name = segments.pop() ?? path;
      let parent = root;
      for (const segment of segments) {
        let child = parent.folders.get(segment);
        if (!child) {
          child = directory();
          parent.folders.set(segment, child);
        }
        parent = child;
      }
      parent.files.push({ id: asset.id, path, name, category, activeByDefault: path === (asset.runtime ?? asset.sourceFiles[0]) });
    }
  }
  return root;
}

function AssetEntries({ entries, parent, selected, choose, remove, searching }: {
  entries: Directory;
  parent: string;
  selected: AssetSelection | undefined;
  choose: (selection: AssetSelection) => void;
  remove: (id: string) => void;
  searching: boolean;
}) {
  return <ul className={parent ? 'sidebar-branch' : undefined}>
    {[...entries.folders.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, folder]) => {
      const path = parent ? `${parent}/${name}` : name;
      return <li key={name}>
        <Collapsible.Root defaultOpen={searching || !parent || path === 'assets/masters' || parent === 'assets/masters' || path.startsWith('src') ||
          !!selected?.path?.startsWith(`${path}/`)}>
          <Collapsible.Trigger className="sidebar-row sidebar-group" title={name}>
            <ChevronRight className="sidebar-chevron" aria-hidden="true" />
            <Folder aria-hidden="true" /><span className="sidebar-label">{name}</span>
          </Collapsible.Trigger>
          <Collapsible.Panel><AssetEntries entries={folder} parent={path} selected={selected} choose={choose} remove={remove} searching={searching} /></Collapsible.Panel>
        </Collapsible.Root>
      </li>;
    })}
    {[...entries.files].sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name, path, category, activeByDefault }) => {
      const { Icon } = viewInfo[category];
      return <li key={`${id}/${path ?? ''}`}>
        <RecordContextMenu label="Delete asset record" remove={() => remove(id)}>
        <Button variant="ghost" size="sm" className="sidebar-row" title={path ?? name}
          aria-current={selected?.id === id && (selected.path ? selected.path === path : activeByDefault) ? 'true' : undefined}
          onClick={() => choose({ id, path })}><Icon aria-hidden="true" /><span className="sidebar-label">{name}</span></Button>
        </RecordContextMenu>
      </li>;
    })}
  </ul>;
}

export function assetTitle(asset: Assets[number]): string {
  return asset.title ?? asset.id.replaceAll('-', ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function AssetNavigator({ assets, selected, choose, view, selectView, remove, query = '' }: {
  assets: Assets;
  selected: AssetSelection | undefined;
  choose: (selection: AssetSelection) => void;
  view: AssetView;
  selectView: (view: AssetView) => void;
  remove: (id: string) => void;
  query?: string;
}) {
  const tree = buildTree(query ? assets.filter((asset) =>
    [assetTitle(asset), asset.id, ...asset.sourceFiles, asset.runtime ?? ''].some((value) => value.toLocaleLowerCase().includes(query))) : assets,
  query ? 'files' : view);
  return <nav className="sidebar-navigator" aria-label="Asset browser">
    <Tabs.Root value={view} onValueChange={selectView}>
      {!query && <Tabs.List className="workspace-views asset-views" aria-label="Asset views">
        {assetViews.map((value) => {
          const { Icon, label } = viewInfo[value];
          return <Tabs.Tab key={value} value={value} title={label}><Icon size={14} aria-hidden="true" /><span className="max-w-full truncate">{label}</span></Tabs.Tab>;
        })}
      </Tabs.List>}
      <Tabs.Panel value={view} key={view}>
        {tree.files.length || tree.folders.size
          ? <AssetEntries key={query ? 'search' : 'browse'} entries={tree} parent="" selected={selected} choose={choose} remove={remove} searching={!!query} />
          : <p className="rail-empty notice">{query ? 'No matching assets.' : viewInfo[view].empty}</p>}
      </Tabs.Panel>
    </Tabs.Root>
  </nav>;
}
