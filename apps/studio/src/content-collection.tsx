import type { ContentReference } from '@aigdk/devkit/content-diagnostics';
import type { ContentRecord } from '@aigdk/schemas';
import { ChevronRight, Plus, Search } from './studio-icons.tsx';
import { Button } from './button.tsx';
import { Input } from './form-controls.tsx';
import { contentDescriptions, contentLabels, contentSingular } from './content-kinds.ts';
import { referenceLabel } from './record-references.tsx';
import type { GameInspection } from './contracts.ts';

export function ContentCollection({ game, kind, references, query, search, pick, create }: {
  game: GameInspection;
  kind: ContentRecord['kind'];
  references: ContentReference[];
  query: string;
  search: (value: string) => void;
  pick: (record: ContentRecord) => void;
  create: () => void;
}) {
  if (!game.catalog) return <p className="notice">The content catalog has errors. See Project → Validation for details.</p>;
  const title = contentLabels[kind];
  const entries = game.catalog.filter((record) => record.kind === kind);
  const ids = new Set(entries.map(({ id }) => id));
  const usage = new Map<string, Set<string>>();
  for (const { from, to } of references) {
    if (to.kind !== 'content' || !ids.has(to.contentId)) continue;
    const label = referenceLabel(game, from);
    if (!label) continue;
    const labels = usage.get(to.contentId) ?? new Set<string>();
    labels.add(label);
    usage.set(to.contentId, labels);
  }
  const filter = query.trim().toLocaleLowerCase();
  const records = entries.filter((record) =>
    [record.title, record.id, record.summary, ...(usage.get(record.id) ?? [])].some((value) => value.toLocaleLowerCase().includes(filter)))
    .sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  return <section className="content-workspace content-collection" aria-label={title + ' collection'}>
    <header className="game-heading">
      <div>
        <h2>{title}</h2>
        {contentDescriptions[kind] && <p className="text-sm text-muted-foreground">{contentDescriptions[kind]}</p>}
      </div>
      <Button variant="outline" type="button" onClick={create}><Plus aria-hidden="true" />New {contentSingular[kind]}</Button>
    </header>
    <div className="relative max-w-sm">
      <Search aria-hidden="true" size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" className="ps-8" aria-label={'Search ' + title.toLocaleLowerCase()}
        placeholder={'Search ' + title.toLocaleLowerCase()} value={query} onChange={(event) => search(event.currentTarget.value)} />
    </div>
    {records.length ? <table>
      <thead><tr><th scope="col">Name</th><th scope="col">Used by</th></tr></thead>
      <tbody>{records.map((record) => {
        const labels = [...(usage.get(record.id) ?? [])];
        return <tr key={record.id}>
          <td><Button className="inspector-record h-auto whitespace-normal py-2" variant="ghost" type="button"
            aria-label={record.title} onClick={() => pick(record)}>
            <span className="grid gap-1">
              <strong>{record.title}</strong>
              <span className="line-clamp-2 text-muted-foreground">{record.summary}</span>
            </span>
            <ChevronRight aria-hidden="true" />
          </Button></td>
          <td>{labels.length ? <span title={labels.join('\n')}>{labels.slice(0, 2).join(', ')}
            {labels.length > 2 && ` +${labels.length - 2}`}</span> : <span className="text-muted-foreground">—</span>}</td>
        </tr>;
      })}</tbody>
    </table> : <p className="notice" role="status">{filter ? 'No matching records.' : 'No records yet.'}</p>}
  </section>;
}
