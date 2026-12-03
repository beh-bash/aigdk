import { useEffect, useState } from 'react';
import { ChevronRight, Folder, Plus, Save, Trash2 } from './studio-icons.tsx';
import { contentRecord } from '@aigdk/schemas';
import type { ContentCatalog, ContentRecord, RecordLink, SceneManifest } from '@aigdk/schemas';
import { Button } from './button.tsx';
import { Checkbox, Input, Textarea } from './form-controls.tsx';
import { Badge, ErrorAlert, Spinner } from './studio-feedback.tsx';
import { contentLabels, storyKinds, worldKinds } from './content-kinds.ts';
import { DialogueEditor, VariantsEditor } from './content-fields.tsx';
import type { GameInspection } from './contracts.ts';
import { studioPost } from './studio-api.ts';
import { IconButton } from './icon-button.tsx';
import { RecordContextMenu } from './record-context-menu.tsx';

type Kind = ContentRecord['kind'];

export function ContentNavigator({ game, world, kind, selected, pickKind, pick, remove, query = '' }: {
  game: GameInspection; world: boolean; kind: Kind; selected: string | undefined;
  pickKind: (kind: Kind) => void; pick: (record: ContentRecord) => void;
  remove: (record: ContentRecord) => void;
  query?: string;
}) {
  const categories = world ? worldKinds : storyKinds;
  const [open, setOpen] = useState<Kind[]>(selected ? [kind] : []);
  useEffect(() => {
    if (selected) setOpen((current) => current.includes(kind) ? current : [...current, kind]);
  }, [kind, selected]);
  return <nav className="sidebar-navigator" aria-label={world ? 'World records' : 'Story records'}>
    <ul>{categories.map((category) => {
      const entries = game.catalog?.filter((record) => record.kind === category &&
        (!query || [record.title, record.id, contentLabels[category]].some((value) => value.toLocaleLowerCase().includes(query)))) ?? [];
      if (query && entries.length === 0) return null;
      const expanded = !!query || open.includes(category);
      return <li key={category}>
        <Button variant="ghost" size="sm" className="sidebar-row sidebar-group" aria-expanded={expanded} onClick={() => {
          if (query || !expanded) {
            if (category !== kind || selected === undefined) pickKind(category);
            setOpen((current) => current.includes(category) ? current : [...current, category]);
          } else {
            setOpen((current) => current.filter((entry) => entry !== category));
          }
        }}>
          <ChevronRight aria-hidden="true" className="sidebar-chevron" /><Folder aria-hidden="true" />
          <span className="sidebar-label" title={contentLabels[category]}>{contentLabels[category]}</span>
          <Badge variant="ghost" className="sidebar-count">{entries.length}</Badge>
        </Button>
        {expanded && entries.length > 0 && <ul className="sidebar-branch">{entries.map((record) => <li key={record.id}>
          <RecordContextMenu label={'Delete ' + singular[record.kind]} remove={() => remove(record)}>
          <Button variant="ghost" size="sm" className="sidebar-row" title={record.title} aria-current={selected === record.id ? 'true' : undefined}
            onClick={() => pick(record)}><span className="sidebar-label">{record.title}</span></Button>
          </RecordContextMenu>
        </li>)}</ul>}
      </li>;
    })}</ul>
  </nav>;
}

const singular: Record<Kind, string> = {
  location: 'location', character: 'character', creature: 'creature', group: 'group', item: 'item',
  dialogue: 'dialogue', beat: 'story beat', puzzle: 'puzzle', encounter: 'encounter',
};

const detailFields: Partial<Record<Kind, [string, string][]>> = {
  group: [['memberIds', 'Member IDs']],
  dialogue: [['lines', 'Dialogue lines']],
  beat: [['effects', 'Effects']],
  puzzle: [['steps', 'Puzzle steps']],
  encounter: [['participants', 'Participants'], ['outcomes', 'Outcomes']],
};

export function ContentWorkspace({ game, kind, selected, recordUrl, onSaved, remove }: {
  game: GameInspection; kind: Kind; selected: ContentRecord | undefined;
  recordUrl: (target: RecordLink) => string; onSaved: (catalog: ContentCatalog, record: ContentRecord) => void;
  remove: (record: ContentRecord) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean }>();
  const [previous, setPrevious] = useState<ContentRecord | null>(selected ?? null);
  const edit = creating ? undefined : previous ?? undefined;
  if (!game.catalog) return <p className="notice">The content catalog has errors. See Project → Validation for details.</p>;
  return <div className="content-workspace">
    <header className="game-heading">
      <div><h2>{creating ? 'New ' + singular[kind] : selected?.title ?? contentLabels[kind]}</h2>
        {selected && !creating && <code>{selected.id}</code>}</div>
      {!creating && <div className="flex items-center gap-1">
        <Button variant="outline" onClick={() => { setNotice(undefined); setCreating(true); }}>
          <Plus aria-hidden="true" />New {singular[kind]}
        </Button>
        {selected && <IconButton label={'Delete ' + singular[kind]} variant="destructive" onClick={() => remove(selected)}>
          <Trash2 aria-hidden="true" />
        </IconButton>}
      </div>}
    </header>
    {notice && (notice.error ? <ErrorAlert>{notice.text}</ErrorAlert> : <p className="notice" role="status">{notice.text}</p>)}
    {(creating || selected) && <form className="scene-inspector content-form" key={creating ? 'new' : edit?.id}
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
      <VariantsEditor assets={game.assets} value={edit?.variants} />
      {kind === 'dialogue' && <DialogueEditor game={game} value={edit?.kind === 'dialogue' ? edit.lines : undefined} />}
      {detailFields[kind]?.filter(([key]) => key !== 'lines').map(([key, label]) => <JsonField name={key} label={label} key={key}
        value={edit ? edit[key as keyof typeof edit] : undefined} />)}
      <div className="hotspot-list">
        <Button type="submit" disabled={saving}>
          {saving ? <Spinner /> : creating ? <Plus aria-hidden="true" /> : <Save aria-hidden="true" />}
          {saving ? 'Saving…' : creating ? 'Create record' : 'Save record'}
        </Button>
        {creating && <Button variant="ghost" disabled={saving} onClick={() => { setCreating(false); setNotice(undefined); }}>Cancel</Button>}
      </div>
    </form>}
    {!creating && selected && <RecordLinks game={game} record={selected} recordUrl={recordUrl} />}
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

export function sceneRecordLinks(scene: SceneManifest[number], hotspotId?: string): string[] {
  const actionLink = (action: SceneManifest[number]['hotspots'][number]['interaction']) => {
    if (!action) return;
    switch (action.type) {
      case 'dialogue': return action.dialogueId;
      case 'beat': return action.beatId;
      case 'puzzle': return action.puzzleId;
      case 'encounter': return action.encounterId;
    }
  };
  const active = hotspotId ? scene.hotspots.find(({ id }) => id === hotspotId) : undefined;
  return [...new Set([
    actionLink(active?.interaction),
    scene.locationId,
    ...(scene.actors ?? []).map(({ actorId }) => actorId),
    ...scene.props.map(({ itemId }) => itemId),
    ...scene.hotspots.map(({ interaction }) => actionLink(interaction)),
  ].filter((id): id is string => !!id))];
}

function RecordLinks({ game, record, recordUrl }: {
  game: GameInspection; record: ContentRecord; recordUrl: (target: RecordLink) => string;
}) {
  const media = [...new Set([...record.references.map(({ assetId }) => assetId), ...record.variants.map(({ assetId }) => assetId)])];
  const scenes = game.scenes?.filter((scene) => sceneRecordLinks(scene).includes(record.id)) ?? [];
  if (!media.length && !scenes.length) return null;
  return <section className="content-links">
    <h3>Linked records</h3>
    <ul>
      {media.map((assetId) => <li key={'asset:' + assetId}><a className="record-link" href={recordUrl({ kind: 'asset', assetId })}>{assetId}</a></li>)}
      {scenes.map((scene) => <li key={'scene:' + scene.id}><a className="record-link"
        href={recordUrl({ kind: 'scene', sceneId: scene.id })}>{scene.title}</a></li>)}
    </ul>
  </section>;
}
