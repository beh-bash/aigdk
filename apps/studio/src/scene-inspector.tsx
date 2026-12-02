import { useEffect, useRef, useState } from 'react';
import { Plus, RotateCcw, Save, Trash2 } from './studio-icons.tsx';
import type { SceneDetails, SceneManifest } from '@aigdk/schemas';
import { Button } from './button.tsx';
import { Input, Textarea } from './form-controls.tsx';
import { IconButton } from './icon-button.tsx';
import { SelectField } from './select.tsx';
import { SceneGroupField } from './scene-group-field.tsx';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';
import { VariantsEditor } from './content-fields.tsx';
import type { GameInspection } from './contracts.ts';
import { studioPost } from './studio-api.ts';

export function SceneInspector({ game, scene, referenceIndex, onSave }: {
  game: GameInspection;
  scene: SceneManifest[number];
  referenceIndex?: number | undefined;
  onSave: (scenes: SceneManifest) => void;
}) {
  const [draft, setDraft] = useState<{ previous: SceneDetails; next: SceneDetails }>();
  const [saving, setSaving] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const focusedReference = useRef<HTMLDivElement>(null);
  const { title, summary, group, references, locationId, backgroundAssetId, actors, props, onEnter, variants } = scene;
  const current = { title, summary, group, references, locationId, backgroundAssetId, actors, props, onEnter, variants };
  const details = draft?.next ?? current;
  const assets = game.assets ?? [];
  const assetOptions = assets.map(({ id }) => ({ value: id, label: id }));

  useEffect(() => {
    focusedReference.current?.scrollIntoView({ block: 'nearest' });
  }, [referenceIndex]);

  function change(next: SceneDetails) {
    setNotice(undefined);
    setDraft({ previous: draft?.previous ?? current, next });
  }

  function changeReference(index: number, update: Partial<SceneDetails['references'][number]>) {
    change({ ...details, references: details.references.map((entry, i) => i === index ? { ...entry, ...update } : entry) });
  }

  async function save(form: HTMLFormElement) {
    if (saving) return;
    setSaving(true);
    setNotice(undefined);
    try {
      const fields = new FormData(form);
      const repeated = (key: string) => {
        try {
          const value: unknown = JSON.parse(String(fields.get(key)));
          if (!Array.isArray(value)) throw new Error();
          return value.length ? value : undefined;
        } catch { throw new Error(key + ' must be a JSON array.'); }
      };
      const next = { ...details, group: details.group?.trim() || undefined,
        actors: repeated('Actors'), props: repeated('Props') ?? [], onEnter: repeated('Entry effects'), variants: repeated('Scene variants') };
      const response = await studioPost('scene-details', {
        gameId: game.id, sceneId: scene.id, details: next, previous: draft?.previous ?? current,
      });
      const result = await response.json() as { scenes: SceneManifest };
      onSave(result.scenes);
      setDraft(undefined);
      setNotice({ text: 'Scene saved.' });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Could not save the scene.', error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="scene-inspector" aria-label="Scene settings" onSubmit={(event) => { event.preventDefault(); void save(event.currentTarget); }}>
      <h2>Scene settings</h2>
      <label>Title<Input required value={details.title} onChange={(event) => change({ ...details, title: event.target.value })} /></label>
      <label>Summary<Textarea required rows={3} value={details.summary}
        onChange={(event) => change({ ...details, summary: event.target.value })} /></label>
      <SceneGroupField key={JSON.stringify([group, resetCount])} scenes={game.scenes ?? []} value={details.group} disabled={saving}
        onChange={(value) => change({ ...details, group: value })} />
      <SelectField label="Location" value={details.locationId ?? ''}
        onValueChange={(value) => change({ ...details, locationId: value || undefined })}
        options={[{ value: '', label: 'None' },
          ...(game.catalog ?? []).filter(({ kind }) => kind === 'location').map(({ id, title }) => ({ value: id, label: title }))]} />
      <SelectField label="Default background" value={details.backgroundAssetId ?? ''}
        onValueChange={(value) => change({ ...details, backgroundAssetId: value || undefined })}
        options={[{ value: '', label: 'First scene reference' },
          ...assets.filter(({ kind }) => kind === 'image').map(({ id, title }) => ({ value: id, label: title ?? id }))]} />
      <details className="scene-details"><summary>Actors, props, variants, and cues</summary>
        <VariantsEditor assets={game.assets} value={variants} label="Scene variants" name="Scene variants" key={JSON.stringify(variants)} />
        {([['Actors', actors], ['Props', props], ['Entry effects', onEnter]] as const).map(([label, value]) =>
          <label key={label}>{label}<Textarea className="content-json" name={label} spellCheck={false} rows={4}
            key={JSON.stringify(value)} defaultValue={JSON.stringify(value ?? [], null, 2)} /></label>)}
      </details>
      <section className="reference-editor" aria-label="Asset references">
        <header>
          <h3>Asset references</h3>
          <IconButton size="icon-sm" label="Add asset reference" disabled={!assets.length || saving}
            onClick={() => change({ ...details, references: [...details.references, { assetId: '', role: '' }] })}><Plus aria-hidden="true" /></IconButton>
        </header>
        {details.references.map((reference, index) => (
          <div className="reference-row" key={index} data-focused={referenceIndex === index}
            ref={referenceIndex === index ? focusedReference : undefined}>
            <div>
              <SelectField label="Asset" required placeholder="Select an asset" value={reference.assetId || null}
                onValueChange={(assetId) => changeReference(index, { assetId })}
                options={reference.assetId && !assets.some(({ id }) => id === reference.assetId)
                  ? [{ value: reference.assetId, label: reference.assetId + ' (missing)' }, ...assetOptions]
                  : assetOptions} />
              <label>Role<Input required value={reference.role}
                onChange={(event) => changeReference(index, { role: event.target.value })} /></label>
            </div>
            <IconButton variant="destructive" size="icon-sm" label={`Remove reference ${index + 1}`}
              onClick={() => change({ ...details, references: details.references.filter((_, i) => i !== index) })}><Trash2 aria-hidden="true" /></IconButton>
          </div>
        ))}
      </section>
      {notice && (notice.error ? <ErrorAlert>{notice.text}</ErrorAlert> : <p className="notice" role="status">{notice.text}</p>)}
      <div className="hotspot-list">
        <Button type="submit" disabled={saving}>{saving ? <Spinner /> : <Save aria-hidden="true" />}{saving ? 'Saving…' : 'Save scene'}</Button>
        {draft && <Button variant="ghost" size="sm" disabled={saving}
          onClick={() => { setDraft(undefined); setNotice(undefined); setResetCount((count) => count + 1); }}><RotateCcw aria-hidden="true" />Reset scene draft</Button>}
      </div>
    </form>
  );
}
