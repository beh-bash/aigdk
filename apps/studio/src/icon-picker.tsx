import { useEffect, useId, useRef, useState } from 'react';
import { Button } from './button.tsx';
import type { CatalogIcon, IconCatalogPage } from './contracts.ts';
import { Input } from './form-controls.tsx';
import type { UploadResult } from './record-creation.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { SelectField } from './select.tsx';
import { studioGet, studioPost } from './studio-api.ts';
import { StudioDialog } from './studio-dialog.tsx';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';
import { Image, Search, Upload } from './studio-icons.tsx';

type Choice = { icon: CatalogIcon } | { file: File };

function iconPreview(icon: CatalogIcon) {
  return '/api/studio/icon-preview?' + new URLSearchParams({ pack: icon.pack, name: icon.name });
}

function choiceTitle(choice: Choice) {
  return 'icon' in choice ? choice.icon.title : choice.file.name.replace(/\.svg$/i, '').replace(/[-_]+/g, ' ');
}

export function IconPicker({ gameId, imported }: { gameId: string; imported: (result: UploadResult) => void }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState({ query: '', pack: 'gi', page: 0 });
  const [results, setResults] = useState<IconCatalogPage>();
  const [loading, setLoading] = useState(true);
  const [choice, setChoice] = useState<Choice>();
  const [searchError, setSearchError] = useState('');
  const [importError, setImportError] = useState('');
  const [pending, setPending] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const resultsViewport = useRef<HTMLDivElement>(null);
  const formId = useId();

  useEffect(() => {
    if (!open) return;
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
  }, [open, input]);

  function choose(next: Choice) {
    setChoice(next);
    setImportError('');
  }

  function changeSearch(next: typeof input) {
    if (!next.page && resultsViewport.current) resultsViewport.current.scrollTop = 0;
    setLoading(true);
    setSearchError('');
    setInput(next);
  }

  const title = choice ? choiceTitle(choice) : '';
  const suggestedId = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 52).replace(/-$/, '');
  const icon = choice && 'icon' in choice ? choice.icon : undefined;
  const file = choice && 'file' in choice ? choice.file : undefined;

  return <StudioDialog open={open} onOpenChange={(next) => {
    if (pending) return;
    setOpen(next);
    if (!next) {
      setChoice(undefined);
      setImportError('');
      setInput((current) => ({ ...current, page: 0 }));
    } else {
      setLoading(true);
      setSearchError('');
    }
  }} title="Import icon" className="icon-picker-dialog"
    trigger={<Button variant="outline"><Image aria-hidden="true" />Import icon</Button>}
    footer={<>
      <Button variant="outline" type="button" disabled={pending} onClick={() => fileInput.current?.click()}><Upload aria-hidden="true" />Choose SVG</Button>
      <Button type="submit" form={formId} disabled={!choice || pending}>{pending && <Spinner />}{pending ? 'Importing…' : 'Add to game'}</Button>
    </>}>
    <div className="icon-picker-body">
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
              title={entry.title + ' · ' + entry.library} disabled={pending || (loading && !input.page)} onClick={() => choose({ icon: entry })}>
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
          <input ref={fileInput} type="file" accept=".svg,image/svg+xml" hidden onChange={(event) => {
            const next = event.target.files?.[0];
            event.target.value = '';
            if (!next) return;
            if (next.size > 256 * 1024) { setImportError('Choose an SVG up to 256 KB.'); return; }
            choose({ file: next });
          }} />
          {!choice && <p className="text-sm text-muted-foreground">Select an icon or choose an SVG.</p>}
          {choice && <form id={formId} key={icon ? icon.pack + '/' + icon.name : file?.name} className="scene-inspector"
            onSubmit={async (event) => {
              event.preventDefault();
              if (pending) return;
              const fields = Object.fromEntries(new FormData(event.currentTarget));
              setPending(true);
              setImportError('');
              try {
                const svg = file && new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
                const response = await studioPost('import-icon', { ...fields, gameId,
                  ...(icon ? { pack: icon.pack, name: icon.name } : { svg }),
                });
                const result = await response.json() as UploadResult;
                setOpen(false);
                setChoice(undefined);
                setInput((current) => ({ ...current, page: 0 }));
                imported(result);
              } catch (error) {
                setImportError(error instanceof Error ? error.message : 'Could not import the icon.');
              } finally { setPending(false); }
            }}>
            {icon && <img className="icon-picker-image size-10" alt="" src={iconPreview(icon)} />}
            <p className="text-xs text-muted-foreground">{icon ? <>
              <a href={icon.source} target="_blank" rel="noreferrer" className="underline">{icon.library}</a>
              {' · '}
              <a href={icon.licenseUrl} target="_blank" rel="noreferrer" className="underline">{icon.license}</a>
            </> : file?.name}</p>
            <label>Title<Input name="title" defaultValue={title} required maxLength={120} /></label>
            <label>Asset ID<Input name="id" defaultValue={'icon-' + suggestedId} required maxLength={64}
              pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" /></label>
            {icon?.needsCredit && <label>Author credit<Input name="credit" required maxLength={1000} placeholder="Author and source link" /></label>}
            {file && <>
              <label>Source<Input name="source" required maxLength={1000} placeholder="Creator or original asset URL" /></label>
              <label>Usage rights<Input name="rights" required maxLength={1000} placeholder="License and any required credit" /></label>
            </>}
          </form>}
          {importError && <ErrorAlert>{importError}</ErrorAlert>}
        </ScrollArea>
      </div>
    </div>
  </StudioDialog>;
}
