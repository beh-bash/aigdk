import { useState } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import type { ContentRecord } from '@aigdk/schemas';
import { ChevronRight, Folder } from './studio-icons.tsx';
import { Button } from './button.tsx';
import { contentKinds, contentLabels, contentSingular } from './content-kinds.ts';
import { RecordContextMenu } from './record-context-menu.tsx';

type Kind = ContentRecord['kind'];

export function ContentNavigator({ catalog, selected, activeKind, query, pick, browse, remove }: {
  catalog: ContentRecord[] | null;
  selected: string | undefined;
  activeKind: Kind;
  query: string;
  pick: (record: ContentRecord) => void;
  browse: (kind: Kind) => void;
  remove: (record: ContentRecord) => void;
}) {
  const categories = contentKinds.map((kind) => ({
    kind, records: (catalog ?? []).filter((record) => record.kind === kind &&
      [record.title, record.id, contentLabels[kind], kind === 'puzzle' ? 'puzzles' : kind]
        .some((value) => value.toLocaleLowerCase().includes(query))),
  }));
  return <nav className="sidebar-navigator" aria-label="Game Content navigator">
    <ul>{categories.map(({ kind, records }) => <ContentBranch key={kind} kind={kind} records={records} selected={selected}
      active={activeKind === kind} query={query} pick={pick} browse={() => browse(kind)} remove={remove} />)}</ul>
    {query && !categories.some(({ records }) => records.length) && <p className="rail-empty notice" role="status">No matching records.</p>}
  </nav>;
}

function ContentBranch({ kind, records, selected, active, query, pick, browse, remove }: {
  kind: Kind;
  records: ContentRecord[];
  selected: string | undefined;
  active: boolean;
  query: string;
  pick: (record: ContentRecord) => void;
  browse: () => void;
  remove: (record: ContentRecord) => void;
}) {
  const reveal = active ? selected ?? kind : undefined;
  const [open, setOpen] = useState(!!reveal);
  const [previous, setPrevious] = useState(reveal);
  if (previous !== reveal) {
    setPrevious(reveal);
    if (reveal) setOpen(true);
  }
  const expanded = !!query || open;
  return <li hidden={!!query && !records.length}>
    <Collapsible.Root open={expanded} onOpenChange={(next) => { if (!query) setOpen(next); }}>
      <Collapsible.Trigger className="sidebar-row sidebar-group" aria-current={active && !selected ? 'page' : undefined} onClick={browse}>
        <ChevronRight className="sidebar-chevron" aria-hidden="true" /><Folder aria-hidden="true" />
        <span className="sidebar-label">{contentLabels[kind]}</span>
      </Collapsible.Trigger>
      <Collapsible.Panel keepMounted>
        <ul className="sidebar-branch">{records.map((record) => <li key={record.id}>
          <RecordContextMenu label={'Delete ' + contentSingular[kind]} remove={() => remove(record)}>
            <Button variant="ghost" size="sm" className="sidebar-row" title={record.title}
              aria-current={selected === record.id ? 'true' : undefined} onClick={() => pick(record)}>
              <span className="sidebar-label">{record.title}</span>
            </Button>
          </RecordContextMenu>
        </li>)}</ul>
      </Collapsible.Panel>
    </Collapsible.Root>
  </li>;
}
