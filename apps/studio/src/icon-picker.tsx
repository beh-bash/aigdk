import { useEffect, useRef, useState } from 'react';
import { Button } from './button.tsx';
import type { CatalogIcon, IconCatalogPage } from './contracts.ts';
import { Input } from './form-controls.tsx';
import type { UploadResult } from './record-creation.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { SelectField } from './select.tsx';
import { studioGet, studioPost } from './studio-api.ts';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';
import { Search } from './studio-icons.tsx';

function iconPreview(icon: CatalogIcon) {
  return '/api/studio/icon-preview?' + new URLSearchParams({ pack: icon.pack, name: icon.name });
}

export function IconPicker({ gameId, imported, setBusy }: {
  gameId: string;
  imported: (result: UploadResult) => void;
  setBusy: (busy: boolean) => void;
}) {
  const [input, setInput] = useState({ query: '', pack: 'gi', page: 0 });
  const [results, setResults] = useState<IconCatalogPage>();
  const [loading, setLoading] = useState(true);
  const [icon, setIcon] = useState<CatalogIcon>();
  const [searchError, setSearchError] = useState('');
  const [importError, setImportError] = useState('');
  const [pending, setPending] = useState(false);
  const resultsViewport = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const request = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await studioGet('icons', { ...input, page: String(input.page) }, request.signal);
        const page = await response.json() as IconCatalogPage;
        if (!request.signal.aborted) {
          setResults((current) => input.page && current ? { ...page, icons: [...current.icons, ...page.icons] } : page);
          setSearchError('');
        }
      } catch (error) {
        if (!request.signal.aborted) setSearchError(error instanceof Error ? error.message : 'Could not load icons.');
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    }, 150);
    return () => { clearTimeout(timer); request.abort(); };
  }, [input]);

  function choose(next: CatalogIcon) {
    setIcon(next);
    setImportError('');
  }

  function changeSearch(next: typeof input) {
    if (!next.page && resultsViewport.current) resultsViewport.current.scrollTop = 0;
    setLoading(true);
    setSearchError('');
    setInput(next);
  }

  const title = icon?.title ?? '';
  const suggestedId = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 52).replace(/-$/, '');
  return <div className="icon-picker-body">
      <div className="grid gap-2 sm:grid-cols-2 sm:items-end">
        <label className="grid gap-1.5 text-xs font-medium">
          Search icons
          <span className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" className="pl-8" value={input.query} placeholder="Key, potion, door…" maxLength={100}
              onChange={(event) => changeSearch({ ...input, query: event.target.value, page: 0 })} />
          </span>
        </label>
        <SelectField label="Icon pack" value={input.pack || 'all'} options={[{ value: 'all', label: 'All packs' },
          ...(results?.packs ?? [{ id: 'gi', name: 'Game Icons' }]).map(({ id, name }) => ({ value: id, label: name }))]}
          onValueChange={(pack) => { if (pack) changeSearch({ ...input, pack: pack === 'all' ? '' : pack, page: 0 }); }} />
      </div>
      <div className="icon-picker-columns">
        <ScrollArea className="min-h-0 min-w-0" viewportRef={resultsViewport} horizontal={false}
          viewport={{ 'aria-label': 'Icon search results', 'aria-busy': loading, className: 'pr-2' }}>
          {loading && !results?.icons.length && <p className="flex items-center gap-2 text-sm" role="status"><Spinner />Loading icons…</p>}
          {!loading && !searchError && !results?.icons.length && <p className="text-sm text-muted-foreground" role="status">No matching icons.</p>}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,5.5rem),1fr))] gap-1.5">
            {results?.icons.map((entry) => <Button key={entry.pack + '/' + entry.name} variant="outline"
              className="h-auto min-w-0 flex-col gap-1 px-2 py-2 aria-pressed:border-ring aria-pressed:bg-secondary"
              aria-pressed={icon?.pack === entry.pack && icon.name === entry.name}
              title={entry.title + ' · ' + entry.library} disabled={pending || (loading && !input.page)} onClick={() => choose(entry)}>
              <img className="icon-picker-image size-6" alt="" src={iconPreview(entry)} loading="lazy" />
              <span className="w-full truncate text-xs">{entry.title}</span>
            </Button>)}
          </div>
          {searchError ? <div className="mt-2 grid gap-2">
            <ErrorAlert>{searchError}</ErrorAlert>
            <Button size="sm" variant="outline" className="justify-self-start" onClick={() => changeSearch({ ...input })}>Retry</Button>
          </div> : results?.hasMore && <div className="mt-2 flex justify-center">
            <Button size="sm" variant="outline" disabled={loading || pending}
              onClick={() => changeSearch({ ...input, page: input.page + 1 })}>
              {loading && !!input.page && <Spinner />}{loading && input.page ? 'Loading icons…' : 'Load more'}
            </Button>
          </div>}
        </ScrollArea>
        <ScrollArea className="icon-picker-details min-h-0 min-w-0" horizontal={false}
          viewport={{ 'aria-label': 'Selected icon', className: 'pr-2' }}>
          {!icon && <p className="text-sm text-muted-foreground">Select an icon to review it.</p>}
          {icon && <form key={icon.pack + '/' + icon.name} className="scene-inspector"
            onSubmit={async (event) => {
              event.preventDefault();
              if (pending) return;
              const fields = Object.fromEntries(new FormData(event.currentTarget));
              setPending(true);
              setBusy(true);
              setImportError('');
              try {
                const response = await studioPost('import-icon', { ...fields, gameId, pack: icon.pack, name: icon.name });
                imported(await response.json() as UploadResult);
              } catch (error) {
                setImportError(error instanceof Error ? error.message : 'Could not import the icon.');
              } finally { setPending(false); setBusy(false); }
            }}>
            <img className="icon-picker-image size-10" alt="" src={iconPreview(icon)} />
            <p className="text-xs text-muted-foreground">
              <a href={icon.source} target="_blank" rel="noreferrer" className="underline">{icon.library}</a>
              {' · '}
              <a href={icon.licenseUrl} target="_blank" rel="noreferrer" className="underline">{icon.license}</a>
            </p>
            <label>Title<Input name="title" defaultValue={title} required maxLength={120} /></label>
            <label>Asset ID<Input name="id" defaultValue={'icon-' + suggestedId} required maxLength={64}
              pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" /></label>
            {icon.needsCredit && <label>Author credit<Input name="credit" required maxLength={1000} placeholder="Author and source link" /></label>}
            <Button type="submit" disabled={pending}>{pending && <Spinner />}{pending ? 'Importing…' : 'Add to game'}</Button>
          </form>}
          {importError && <ErrorAlert>{importError}</ErrorAlert>}
        </ScrollArea>
      </div>
    </div>;
}
