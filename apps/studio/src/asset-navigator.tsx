import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronDown, FileAudio, FileImage, Folder } from 'lucide-react';
import type { GameInspection } from './contracts.ts';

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
    if (!files.length) root.files.push({ id: asset.id, name: asset.id, kind: asset.kind });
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
  return <ul className="asset-entries">
    {[...entries.folders.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, folder]) => {
      const path = parent ? `${parent}/${name}` : name;
      return <li key={name}>
        <Collapsible.Root defaultOpen={!parent || path.startsWith('src') || !!selected?.path?.startsWith(`${path}/`)}>
          <Collapsible.Trigger className="scene-group">
            <ChevronDown className="group-chevron" size={13} aria-hidden="true" />
            <Folder size={14} aria-hidden="true" /><span>{name}</span>
          </Collapsible.Trigger>
          <Collapsible.Panel><AssetEntries entries={folder} parent={path} selected={selected} choose={choose} /></Collapsible.Panel>
        </Collapsible.Root>
      </li>;
    })}
    {[...entries.files].sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name, path, kind }) => {
      const Icon = kind === 'image' ? FileImage : FileAudio;
      return <li key={`${id}/${path ?? ''}`}>
        <button type="button" className="asset-file" title={path ?? name}
          aria-current={selected?.id === id && selected.path === path ? 'true' : undefined}
          onClick={() => choose({ id, path })}><Icon size={14} aria-hidden="true" /><span>{name}</span></button>
      </li>;
    })}
  </ul>;
}

export function AssetNavigator({ assets, selected, choose }: {
  assets: Assets;
  selected: AssetSelection | undefined;
  choose: (selection: AssetSelection) => void;
}) {
  if (!assets.length) return <p className="rail-empty notice">No assets yet.</p>;
  return <nav className="scene-navigator asset-navigator" aria-label="Asset folders">
    <h2 className="rail-label">Files</h2>
    <AssetEntries entries={buildTree(assets)} parent="" selected={selected} choose={choose} />
  </nav>;
}
