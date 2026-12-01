import { Collapsible } from '@base-ui/react/collapsible';
import { Tabs } from '@base-ui/react/tabs';
import { ChevronRight, FileAudio, FileImage, Folder } from './studio-icons.tsx';
import { Button } from './button.tsx';
import type { GameInspection } from './contracts.ts';
import type { AssetView } from './studio-store.ts';

type Assets = NonNullable<GameInspection['assets']>;
export type AssetSelection = { id: string; path?: string | undefined };
type FileEntry = AssetSelection & { name: string; kind: Assets[number]['kind'] };
type Directory = { folders: Map<string, Directory>; files: FileEntry[] };

function directory(): Directory {
  return { folders: new Map(), files: [] };
}

function buildTree(assets: Assets): Directory {
  const root = directory();
  const paths = new Set<string>();
  for (const asset of assets) {
    const files = [...asset.sourceFiles, ...(asset.runtime ? [asset.runtime] : [])];
    for (const path of files) {
      const key = `${asset.id}/${path}`;
      if (paths.has(key)) continue;
      paths.add(key);
      const segments = path.split('/');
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
      parent.files.push({ id: asset.id, path, name, kind: asset.kind });
    }
  }
  return root;
}

function AssetEntries({ entries, parent, selected, choose }: {
  entries: Directory;
  parent: string;
  selected: AssetSelection | undefined;
  choose: (selection: AssetSelection) => void;
}) {
  return <ul className={parent ? 'sidebar-branch' : undefined}>
    {[...entries.folders.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, folder]) => {
      const path = parent ? `${parent}/${name}` : name;
      return <li key={name}>
        <Collapsible.Root defaultOpen={!parent || path.startsWith('src') || !!selected?.path?.startsWith(`${path}/`)}>
          <Collapsible.Trigger className="sidebar-row sidebar-group" title={name}>
            <ChevronRight className="sidebar-chevron" aria-hidden="true" />
            <Folder aria-hidden="true" /><span className="sidebar-label">{name}</span>
          </Collapsible.Trigger>
          <Collapsible.Panel><AssetEntries entries={folder} parent={path} selected={selected} choose={choose} /></Collapsible.Panel>
        </Collapsible.Root>
      </li>;
    })}
    {[...entries.files].sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name, path, kind }) => {
      const Icon = kind === 'image' ? FileImage : FileAudio;
      return <li key={`${id}/${path ?? ''}`}>
        <Button variant="ghost" size="sm" className="sidebar-row" title={path ?? name}
          aria-current={selected?.id === id && selected.path === path ? 'true' : undefined}
          onClick={() => choose({ id, path })}><Icon aria-hidden="true" /><span className="sidebar-label">{name}</span></Button>
      </li>;
    })}
  </ul>;
}

export function assetTitle(asset: Assets[number]): string {
  return asset.title ?? asset.id.replaceAll('-', ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function AssetNavigator({ assets, selected, choose, view, selectView }: {
  assets: Assets;
  selected: AssetSelection | undefined;
  choose: (selection: AssetSelection) => void;
  view: AssetView;
  selectView: (view: AssetView) => void;
}) {
  return <nav className="sidebar-navigator" aria-label="Asset browser">
    <Tabs.Root value={view} onValueChange={(value) => {
      if (value === 'image' || value === 'audio' || value === 'files') selectView(value);
    }}>
      <Tabs.List className="workspace-views asset-views" aria-label="Asset views">
        <Tabs.Tab value="image"><FileImage size={14} aria-hidden="true" /> Images</Tabs.Tab>
        <Tabs.Tab value="audio"><FileAudio size={14} aria-hidden="true" /> Audio</Tabs.Tab>
        <Tabs.Tab value="files"><Folder size={14} aria-hidden="true" /> Files</Tabs.Tab>
      </Tabs.List>
      {(['image', 'audio'] as const).map((kind) => {
        const filtered = assets.filter((asset) => asset.kind === kind).sort((a, b) => assetTitle(a).localeCompare(assetTitle(b)));
        const Icon = kind === 'image' ? FileImage : FileAudio;
        return <Tabs.Panel value={kind} key={kind}>
          {filtered.length ? <ul>{filtered.map((asset) => <li key={asset.id}>
            <Button variant="ghost" size="sm" className="sidebar-row" title={assetTitle(asset)}
              aria-current={selected?.id === asset.id ? 'true' : undefined}
              onClick={() => choose({ id: asset.id })}><Icon aria-hidden="true" /><span className="sidebar-label">{assetTitle(asset)}</span></Button>
          </li>)}</ul> : <p className="rail-empty notice">{kind === 'image' ? 'No images yet.' : 'No audio yet.'}</p>}
        </Tabs.Panel>;
      })}
      <Tabs.Panel value="files">
        {assets.some(({ runtime, sourceFiles }) => runtime || sourceFiles.length)
          ? <AssetEntries entries={buildTree(assets)} parent="" selected={selected} choose={choose} />
          : <p className="rail-empty notice">No registered files yet.</p>}
      </Tabs.Panel>
    </Tabs.Root>
  </nav>;
}
