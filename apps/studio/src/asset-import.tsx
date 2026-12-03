import { useRef, useState } from 'react';
import { Tabs } from '@base-ui/react/tabs';
import { gameId, type AssetManifest } from '@aigdk/schemas';
import { mediaTypes, uploadKind, uploadSizeError } from './asset-upload-formats.ts';
import { Button } from './button.tsx';
import { Input } from './form-controls.tsx';
import { IconButton } from './icon-button.tsx';
import { IconPicker } from './icon-picker.tsx';
import type { UploadResult } from './record-creation.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { studioImport } from './studio-api.ts';
import { StudioDialog } from './studio-dialog.tsx';
import { Badge, ErrorAlert, Spinner } from './studio-feedback.tsx';
import { FileAudio, FileImage, Image, Upload, X } from './studio-icons.tsx';

type UploadRow = {
  key: string;
  file: File;
  extension: string;
  id: string;
  title: string;
  source: string;
  rights: string;
  imported?: true;
  error?: string | undefined;
};

const accept = [...mediaTypes.image.keys(), ...mediaTypes.audio.keys()].join(',');

export function AssetImport({ projectId, assets, accepted, select }: {
  projectId: string;
  assets: AssetManifest;
  accepted: (result: UploadResult) => void;
  select: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('upload');
  const lastImported = useRef<string>(undefined);

  function recordImport(result: UploadResult) {
    accepted(result);
    lastImported.current = result.asset.id;
  }

  function close() {
    setOpen(false);
    if (lastImported.current) select(lastImported.current);
    lastImported.current = undefined;
  }

  return <StudioDialog open={open} onOpenChange={(next) => {
    if (next) { setTab('upload'); setOpen(true); }
    else if (!busy) close();
  }} title="Import assets" className="asset-import-dialog"
    trigger={<IconButton label="Import assets" side="bottom" size="icon-sm"><Upload aria-hidden="true" /></IconButton>}>
    {open && <Tabs.Root value={tab} onValueChange={setTab} className="asset-import-tabs">
      <Tabs.List aria-label="Import source" className="tool-tabs">
        <Tabs.Tab value="upload" disabled={busy}><Upload aria-hidden="true" />Upload files</Tabs.Tab>
        <Tabs.Tab value="icons" disabled={busy}><Image aria-hidden="true" />Icon library</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="upload" keepMounted className="asset-import-panel">
        <UploadFiles projectId={projectId} assets={assets} busy={busy} setBusy={setBusy} accepted={recordImport} close={close} />
      </Tabs.Panel>
      <Tabs.Panel value="icons" className="asset-import-panel">
        <IconPicker gameId={projectId} imported={(result) => { recordImport(result); close(); }} setBusy={setBusy} />
      </Tabs.Panel>
    </Tabs.Root>}
  </StudioDialog>;
}

function UploadFiles({ projectId, assets, busy, setBusy, accepted, close }: {
  projectId: string;
  assets: AssetManifest;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  accepted: (result: UploadResult) => void;
  close: () => void;
}) {
  const [rows, setRows] = useState<UploadRow[]>([]);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const imported = rows.filter((row) => row.imported).length;
  const remaining = rows.length - imported;

  function queue(files: FileList) {
    if (busy) return;
    setRows((current) => {
      const next = [...current];
      const used = new Set([...assets, ...current].map(({ id }) => id));
      for (const file of files) {
        const key = JSON.stringify([file.name, file.size, file.lastModified]);
        if (next.some((row) => row.key === key)) continue;
        const extension = file.name.match(/.+(\.[^.]+)$/)?.[1]?.toLowerCase() ?? '';
        const title = file.name.slice(0, file.name.length - extension.length).replace(/[-_]+/g, ' ').trim().slice(0, 120) || 'Asset';
        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 52).replace(/-$/, '');
        const candidate = extension === '.svg' && slug ? 'icon-' + slug : slug;
        const base = gameId.safeParse(candidate).success ? candidate : `asset${slug ? '-' + slug : ''}`;
        let id = base;
        for (let suffix = 2; used.has(id); suffix++) id = `${base}-${suffix}`;
        used.add(id);
        next.push({ key, file, extension, id, title, source: '', rights: '' });
      }
      return next;
    });
  }

  function update(key: string, changes: Partial<UploadRow>) {
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...changes } : row));
  }

  async function submit() {
    if (busy || !remaining) return;
    setBusy(true);
    const used = new Set(assets.map(({ id }) => id));
    try {
      for (const row of rows) {
        if (row.imported || fileError(row)) continue;
        const id = row.id.trim();
        const title = row.title.trim();
        const source = row.source.trim();
        const rights = row.rights.trim();
        const error = !gameId.safeParse(id).success ? 'Enter a valid kebab-case asset ID.'
          : used.has(id) ? 'This asset ID is already in use.'
            : !title ? 'Enter a title.'
              : row.extension === '.svg' && (!source || !rights) ? 'Record the source and usage rights for this icon.' : undefined;
        if (error) { update(row.key, { error }); continue; }
        try {
          const response = await studioImport(projectId, { id, title, source, rights }, row.file);
          accepted(await response.json() as UploadResult);
          used.add(id);
          update(row.key, { imported: true, error: undefined });
        } catch (failure) {
          update(row.key, { error: failure instanceof Error ? failure.message : 'Could not import this file.' });
        }
      }
    } finally { setBusy(false); }
  }

  return <form className="asset-upload-panel" onSubmit={(event) => {
    event.preventDefault();
    void submit();
  }}>
    <div className="asset-upload-drop" data-dragging={dragging || undefined}
      onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={(event) => { event.preventDefault(); setDragging(false); queue(event.dataTransfer.files); }}>
      <input ref={input} type="file" accept={accept} multiple hidden onChange={(event) => {
        if (event.currentTarget.files) queue(event.currentTarget.files);
        event.currentTarget.value = '';
      }} />
      <Upload aria-hidden="true" className="size-5 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Drop files here</p>
        <p className="text-xs text-muted-foreground">Images and audio up to 20 MB. SVG icons up to 256 KB.</p>
      </div>
      <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>Browse files</Button>
    </div>
    <ScrollArea className="min-h-0 min-w-0" horizontal={false} viewport={{ 'aria-label': 'Files to import', className: 'pr-2' }}>
      {rows.length > 0 && <ul className="grid gap-2">
        {rows.map((row) => {
          const invalid = fileError(row);
          const Icon = uploadKind(row.extension) === 'audio' ? FileAudio : FileImage;
          return <li key={row.key} className="asset-upload-row">
            <div className="flex items-center gap-2">
              <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-sm" title={row.file.name}>{row.file.name}</span>
              {row.imported ? <Badge variant="outline">Imported</Badge> :
                <IconButton label={'Remove ' + row.file.name} size="icon-sm" disabled={busy}
                  onClick={() => setRows((current) => current.filter(({ key }) => key !== row.key))}><X aria-hidden="true" /></IconButton>}
            </div>
            {!row.imported && !invalid && <>
              <div className="asset-upload-fields">
                <label>Title<Input maxLength={120} disabled={busy} value={row.title}
                  onChange={(event) => update(row.key, { title: event.target.value, error: undefined })} /></label>
                <label>Asset ID<Input maxLength={64} disabled={busy} value={row.id}
                  onChange={(event) => update(row.key, { id: event.target.value, error: undefined })} /></label>
              </div>
              <details open={row.extension === '.svg' || undefined}>
                <summary className="cursor-pointer text-xs text-muted-foreground">
                  {row.extension === '.svg' ? 'Source and rights required' : 'Source and rights'}
                </summary>
                <div className="asset-upload-fields mt-2">
                  <label>Source<Input maxLength={1000} disabled={busy} value={row.source}
                    onChange={(event) => update(row.key, { source: event.target.value, error: undefined })} /></label>
                  <label>Usage rights<Input maxLength={1000} disabled={busy} value={row.rights}
                    onChange={(event) => update(row.key, { rights: event.target.value, error: undefined })} /></label>
                </div>
              </details>
            </>}
            {(invalid || row.error) && <ErrorAlert>{invalid || row.error}</ErrorAlert>}
          </li>;
        })}
      </ul>}
    </ScrollArea>
    <div className="asset-upload-footer">
      <span className="text-xs text-muted-foreground" role="status">{imported > 0 && `${imported} imported`}</span>
      <Button type="button" variant="outline" disabled={busy} onClick={close}>{imported ? 'Done' : 'Cancel'}</Button>
      {remaining > 0 && <Button type="submit" disabled={busy || !rows.some((row) => !row.imported && !fileError(row))}>
        {busy && <Spinner />}{busy ? 'Importing…' : 'Import files'}
      </Button>}
    </div>
  </form>;
}

function fileError(row: UploadRow) {
  return uploadKind(row.extension) ? uploadSizeError(row.extension, row.file.size) : 'This file type is unsupported.';
}
