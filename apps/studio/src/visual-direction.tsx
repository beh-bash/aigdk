import { useEffect, useState, type FormEvent } from 'react';
import type { VisualDirection } from '@aigdk/devkit/visual-look';
import { Button } from './button.tsx';
import { Input, Textarea } from './form-controls.tsx';
import { SelectField } from './select.tsx';
import { studioGet, studioPost } from './studio-api.ts';
import { StudioDialog } from './studio-dialog.tsx';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';

type Template = { id: string; name: string; summary: string };
const emptyLook: VisualDirection = { name: '', summary: '', direction: '' };

export function ProjectVisualDirection({ gameId }: { gameId: string }) {
  const [saved, setSaved] = useState<VisualDirection | null>(null);
  const [draft, setDraft] = useState<VisualDirection>(emptyLook);
  const [templates, setTemplates] = useState<Template[]>();
  const [templateId, setTemplateId] = useState('');
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState<'load' | 'apply' | 'save' | 'export'>();
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [exportError, setExportError] = useState('');
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved ?? emptyLook);
  const ready = !!(draft.name.trim() && draft.summary.trim() && draft.direction.trim());
  const template = templates?.find(({ id }) => id === templateId);

  useEffect(() => {
    const request = new AbortController();
    void studioGet('visual-direction', { game: gameId }, request.signal).then(async (response) => {
      const { look, templates } = await response.json() as { look: VisualDirection | null; templates: Template[] };
      if (request.signal.aborted) return;
      setSaved(look);
      setDraft(look ?? emptyLook);
      setTemplates(templates);
      setTemplateId(look?.source?.id ?? '');
      setError('');
    }).catch((failure: unknown) => {
      if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load visual direction.');
    }).finally(() => {
      if (!request.signal.aborted) setBusy(undefined);
    });
    return () => request.abort();
  }, [gameId, reload]);

  function change(field: 'name' | 'summary' | 'direction', value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setStatus('');
  }

  function reloadFromDisk() {
    setBusy('load');
    setStatus('');
    setReload((value) => value + 1);
  }

  async function applyTemplate() {
    if (!template || busy) return;
    setBusy('apply');
    setError('');
    setStatus('');
    try {
      const response = await studioGet('visual-template', { id: template.id });
      const { look } = await response.json() as { look: VisualDirection };
      setDraft(look);
      setStatus('Template loaded into the draft.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not load the template.');
    } finally { setBusy(undefined); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || !ready || busy) return;
    setBusy('save');
    setError('');
    setStatus('');
    try {
      const response = await studioPost('visual-direction', { gameId, look: draft, previous: saved });
      const { look } = await response.json() as { look: VisualDirection };
      setSaved(look);
      setDraft(look);
      setStatus('Visual direction saved.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save visual direction.');
    } finally { setBusy(undefined); }
  }

  async function saveAsTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') ?? '');
    setBusy('export');
    setExportError('');
    try {
      const response = await studioPost('visual-template', {
        gameId, templateId: form.get('id'), look: { name, summary: draft.summary, direction: draft.direction },
      });
      const savedTemplate = await response.json() as Template;
      setTemplates((current) => [...(current ?? []), savedTemplate].sort((a, b) => a.name.localeCompare(b.name)));
      setExportOpen(false);
      setStatus(`Saved “${savedTemplate.name}” to the DevKit template library.`);
    } catch (failure) {
      setExportError(failure instanceof Error ? failure.message : 'Could not save the template.');
    } finally { setBusy(undefined); }
  }

  return <section className="grid max-w-3xl gap-4">
    <header className="grid gap-1">
      <h2>Visual direction</h2>
      <code className="text-muted-foreground">design/visual-direction.json</code>
    </header>
    {error && <ErrorAlert>{error}</ErrorAlert>}
    {status && <p role="status" className="notice">{status}</p>}
    {templates === undefined ? error
      ? <Button variant="outline" className="justify-self-start" disabled={!!busy} onClick={reloadFromDisk}>Retry</Button>
      : <p role="status" className="flex items-center gap-2"><Spinner />Loading visual direction…</p>
      : <>
        <div className="grid gap-2">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <SelectField label="DevKit template" value={templateId} disabled={!!busy}
                options={[{ value: '', label: 'Choose a template' }, ...templates.map(({ id, name }) => ({ value: id, label: name }))]}
                onValueChange={setTemplateId} />
            </div>
            <Button variant="outline" disabled={!template || !!busy} onClick={() => void applyTemplate()}>Use template</Button>
          </div>
          {template && <p className="text-xs text-muted-foreground">{template.summary}</p>}
        </div>
        <form aria-label="Project visual direction" className="grid gap-3" onSubmit={(event) => void save(event)}>
          <label className="grid gap-1 text-xs font-medium">Look name
            <Input required value={draft.name} disabled={!!busy} onChange={(event) => change('name', event.target.value)} />
          </label>
          <label className="grid gap-1 text-xs font-medium">Summary
            <Input required value={draft.summary} disabled={!!busy} onChange={(event) => change('summary', event.target.value)} />
          </label>
          <label className="grid gap-1 text-xs font-medium">Image direction
            <Textarea required rows={10} value={draft.direction} disabled={!!busy}
              onChange={(event) => change('direction', event.target.value)} />
          </label>
          {draft.source && <p className="text-xs text-muted-foreground">Based on <code>{draft.source.id}</code> · v{draft.source.version}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!dirty || !ready || !!busy}>{busy === 'save' && <Spinner />}Save visual direction</Button>
            <Button type="button" variant="outline" disabled={!ready || !!busy} onClick={() => { setExportError(''); setExportOpen(true); }}>Save as template</Button>
            <Button type="button" variant="ghost" disabled={!!busy} onClick={reloadFromDisk}>{dirty ? 'Discard edits and reload' : 'Reload from disk'}</Button>
          </div>
        </form>
      </>}
    {exportOpen && <StudioDialog open title="Save as template" onOpenChange={(open) => {
      if (!open && busy !== 'export') setExportOpen(false);
    }}>
      <form className="grid gap-3" onSubmit={(event) => void saveAsTemplate(event)}>
        <label className="grid gap-1 text-xs font-medium">Template name<Input name="name" required defaultValue={draft.name} /></label>
        <label className="grid gap-1 text-xs font-medium">Template ID
          <Input name="id" required maxLength={64} pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" placeholder="my-look" />
        </label>
        {exportError && <ErrorAlert>{exportError}</ErrorAlert>}
        <Button type="submit" className="justify-self-end" disabled={!!busy}>{busy === 'export' && <Spinner />}Save template</Button>
      </form>
    </StudioDialog>}
  </section>;
}
