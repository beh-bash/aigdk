import { useState } from 'react';
import { ArrowLeft, Plus, Save, Trash2 } from './studio-icons.tsx';
import { contentRecord } from '@aigdk/schemas';
import type { ContentCatalog, ContentRecord } from '@aigdk/schemas';
import { Button } from './button.tsx';
import { Checkbox, Input, Textarea } from './form-controls.tsx';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';
import { contentLabels, contentSingular as singular } from './content-kinds.ts';
import { DialogueEditor, VariantsEditor } from './content-fields.tsx';
import { ContentArtwork } from './content-artwork.tsx';
import type { GameInspection } from './contracts.ts';
import { studioPost } from './studio-api.ts';
import { IconButton } from './icon-button.tsx';

type Kind = ContentRecord['kind'];

const detailFields: Partial<Record<Kind, [string, string][]>> = {
  group: [['memberIds', 'Member IDs']],
  dialogue: [['lines', 'Dialogue lines']],
  beat: [['effects', 'Effects']],
  puzzle: [['steps', 'Interaction steps']],
  encounter: [['participants', 'Participants'], ['outcomes', 'Outcomes']],
};
const visualKinds = new Set<Kind>(['character', 'creature', 'group', 'item', 'location']);

export function ContentWorkspace({ game, kind, selected, mediaUrl, onSaved, remove, backToCollection, startCreating = false }: {
  game: GameInspection; kind: Kind; selected: ContentRecord | undefined;
  mediaUrl: (assetId: string) => string; onSaved: (catalog: ContentCatalog, record: ContentRecord) => void;
  remove: (record: ContentRecord) => void;
  backToCollection: () => void;
  startCreating?: boolean;
}) {
  const [creating, setCreating] = useState(startCreating);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean }>();
  const [previous, setPrevious] = useState<ContentRecord | null>(selected ?? null);
  const [variants, setVariants] = useState(startCreating ? [] : selected?.variants ?? []);
  const [previewIndex, setPreviewIndex] = useState(0);
  const edit = creating ? undefined : previous ?? undefined;
  if (!game.catalog) return <p className="notice">The content catalog has errors. See Project → Validation for details.</p>;
  return <div className="content-workspace">
    <Button type="button" variant="ghost" size="xs" className="mb-2" onClick={backToCollection}>
      <ArrowLeft aria-hidden="true" />Back to {contentLabels[kind]}
    </Button>
    <header className="game-heading">
      <div><h2>{creating ? 'New ' + singular[kind] : selected?.title ?? contentLabels[kind]}</h2>
        {selected && !creating && <code>{selected.id}</code>}</div>
      {!creating && <div className="flex items-center gap-1">
        <Button variant="outline" onClick={() => { setNotice(undefined); setVariants([]); setPreviewIndex(0); setCreating(true); }}>
          <Plus aria-hidden="true" />New {singular[kind]}
        </Button>
        {selected && <IconButton label={'Delete ' + singular[kind]} variant="destructive" onClick={() => remove(selected)}>
          <Trash2 aria-hidden="true" />
        </IconButton>}
      </div>}
    </header>
    {notice && (notice.error ? <ErrorAlert>{notice.text}</ErrorAlert> : <p className="notice" role="status">{notice.text}</p>)}
    {(creating || selected) && <div className="content-record-layout">
    {visualKinds.has(kind) && variants.length > 0 && <ContentArtwork variants={variants} assets={game.assets} mediaUrl={mediaUrl}
      index={previewIndex} select={setPreviewIndex} />}
    <form className="scene-inspector content-form" key={creating ? 'new' : edit?.id}
      onSubmit={async (event) => {
        event.preventDefault();
        if (saving) return;
        const fields = new FormData(event.currentTarget);
        setSaving(true);
        setNotice(undefined);
        try {
          const record = contentRecord.parse({
            kind, id: fields.get('id'), title: fields.get('title'), summary: fields.get('summary'),
            references: parseField(fields.get('references'), 'Asset references'),
            variants: parseField(fields.get('variants'), 'Visual variants'),
            ...(kind === 'item' && { portable: fields.has('portable') }),
            ...Object.fromEntries((detailFields[kind] ?? []).map(([key, label]) => [key, parseField(fields.get(key), label)])),
          });
          const response = await studioPost('content-record', { gameId: game.id, record, previous: creating ? null : edit });
          const { catalog } = await response.json() as { catalog: ContentCatalog };
          setPrevious(record);
          setCreating(false);
          setNotice({ text: 'Saved.', error: false });
          onSaved(catalog, record);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Could not save the record.';
          let details = message;
          if (error instanceof Error && 'issues' in error && Array.isArray(error.issues)) {
            details = (error.issues as { path: PropertyKey[]; message: string }[]).map((issue) =>
              [issue.path.join('.'), issue.message].filter(Boolean).join(': ')).join('\n');
          }
          setNotice({ text: details, error: true });
        } finally { setSaving(false); }
      }}>
      <label>Title<Input name="title" required maxLength={120} defaultValue={edit?.title ?? ''} /></label>
      <label>Record ID<Input name="id" required readOnly={!!edit} maxLength={64}
        pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" defaultValue={edit?.id ?? ''} /></label>
      <label>Summary<Textarea name="summary" required maxLength={3000} rows={3} defaultValue={edit?.summary ?? ''} /></label>
      {kind === 'item' && <label className="content-checkbox"><Checkbox name="portable" aria-label="Can be carried"
        defaultChecked={edit?.kind === 'item' && edit.portable} /> Can be carried</label>}
      <JsonField name="references" label="Asset references" value={edit?.references} />
      <VariantsEditor assets={game.assets} value={variants} selectedId={visualKinds.has(kind) ? variants[previewIndex]?.id : undefined}
        onValueChange={(next) => {
          const current = variants[previewIndex];
          const retained = current ? next.indexOf(current) : -1;
          setVariants(next);
          setPreviewIndex(retained >= 0 ? retained : Math.min(previewIndex, Math.max(0, next.length - 1)));
        }} />
      {kind === 'dialogue' && <DialogueEditor game={game} recordId={edit?.id} value={edit?.kind === 'dialogue' ? edit.lines : undefined} />}
      {detailFields[kind]?.filter(([key]) => key !== 'lines').map(([key, label]) => <JsonField name={key} label={label} key={key}
        value={edit ? edit[key as keyof typeof edit] : undefined} />)}
      <div className="hotspot-list">
        <Button type="submit" disabled={saving}>
          {saving ? <Spinner /> : creating ? <Plus aria-hidden="true" /> : <Save aria-hidden="true" />}
          {saving ? 'Saving…' : creating ? 'Create record' : 'Save record'}
        </Button>
        {creating && <Button type="button" variant="ghost" disabled={saving} onClick={() => {
          if (startCreating) backToCollection();
          else { setCreating(false); setNotice(undefined); setVariants(previous?.variants ?? []); setPreviewIndex(0); }
        }}>Cancel</Button>}
      </div>
    </form></div>}
  </div>;
}

export function JsonField({ name, label, value, onChange }: {
  name?: string; label: string; value?: unknown; onChange?: (value: string) => void;
}) {
  return <label>{label}<Textarea name={name} className="content-json" spellCheck={false} rows={5}
    defaultValue={JSON.stringify(value ?? [], null, 2)} onChange={onChange ? (event) => onChange(event.target.value) : undefined} /></label>;
}

function parseField(value: FormDataEntryValue | null, label: string): unknown {
  try { return JSON.parse(String(value ?? '[]')); }
  catch { throw new Error(label + ' must be valid JSON.'); }
}
