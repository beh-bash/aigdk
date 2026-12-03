import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Tabs } from '@base-ui/react/tabs';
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
import type { ScenePart } from './scene-navigator.tsx';

export function SceneInspector({ game, scene, contents, mediaActions, referenceIndex, entranceId, variantId, inspectScene, placedPart, onSave }: {
  game: GameInspection;
  scene: SceneManifest[number];
  contents: ReactNode;
  mediaActions: ReactNode;
  referenceIndex?: number | undefined;
  entranceId?: string | undefined;
  variantId?: string | undefined;
  inspectScene: boolean;
  placedPart?: ScenePart | undefined;
  onSave: (scenes: SceneManifest) => void;
}) {
  const [draft, setDraft] = useState<{ previous: SceneDetails; next: SceneDetails }>();
  const [saving, setSaving] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const focusedReference = useRef<HTMLDivElement>(null);
  const entranceTarget = useRef<HTMLDivElement>(null);
  const advanced = useRef<HTMLDetailsElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const { title, summary, group, references, locationId, backgroundAssetId, actors, props, onEnter, variants, entrances } = scene;
  const current = { title, summary, group, references, locationId, backgroundAssetId, actors, props, onEnter, variants, entrances };
  const details = draft?.next ?? current;
  const assets = game.assets ?? [];
  const assetOptions = assets.map(({ id, title }) => ({ value: id, label: title ?? id }));
  const [section, setSection] = useState(entranceId || placedPart ? 'contents' : variantId || referenceIndex !== undefined ? 'media' : 'scene');

  useEffect(() => {
    if (inspectScene) setSection('scene');
    else if (entranceId || placedPart) setSection('contents');
    else if (variantId || referenceIndex !== undefined) setSection('media');
  }, [referenceIndex, entranceId, variantId, placedPart, inspectScene]);

  useEffect(() => {
    focusedReference.current?.scrollIntoView({ block: 'nearest' });
    entranceTarget.current?.querySelector('input')?.focus({ preventScroll: true });
    entranceTarget.current?.scrollIntoView({ block: 'nearest' });
  }, [referenceIndex, entranceId, section]);

  useEffect(() => {
    if (!placedPart || section !== 'contents' || !advanced.current) return;
    advanced.current.open = true;
    const field = advanced.current.querySelector<HTMLTextAreaElement>(placedPart.kind === 'actor' ? '[name="Actors"]' : '[name="Props"]');
    field?.scrollIntoView({ block: 'nearest' });
  }, [placedPart, section]);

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

  function changeEntrance(id: string, patch: Partial<typeof entrances[number]>) {
    change({ ...details, entrances: (details.entrances ?? []).map((entry) => entry.id === id ? { ...entry, ...patch } : entry) });
  }

  function addEntrance() {
    const records = details.entrances ?? [];
    let id = 'entrance';
    for (let index = 2; records.some((entry) => entry.id === id); index++) id = 'entrance-' + index;
    change({ ...details, entrances: [...records, { id, label: '' }] });
  }

  return <Tabs.Root value={section} onValueChange={(value) => setSection(value)}>
    <Tabs.List aria-label="Scene inspector sections" className="tool-tabs scene-inspector-tabs">
      <Tabs.Tab value="scene">Scene</Tabs.Tab><Tabs.Tab value="contents">Contents</Tabs.Tab><Tabs.Tab value="media">Media</Tabs.Tab>
    </Tabs.List>
    <form ref={formRef} className="scene-inspector scene-inspector-form" aria-label="Scene settings" noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const invalid = formRef.current?.querySelector<HTMLElement>(':is(input, textarea, select):invalid');
        if (invalid) {
          const tab = invalid.closest<HTMLElement>('[data-inspector-section]')?.dataset.inspectorSection;
          if (tab) setSection(tab);
          setNotice({ text: 'Complete the required fields before saving.', error: true });
          requestAnimationFrame(() => invalid.focus());
          return;
        }
        void save(event.currentTarget);
      }}>
      <Tabs.Panel value="scene" keepMounted className="scene-inspector-fields" data-inspector-section="scene">
      <fieldset disabled={saving} className="contents">
      <label>Title<Input required value={details.title} onChange={(event) => change({ ...details, title: event.target.value })} /></label>
      <label>Summary<Textarea required rows={3} value={details.summary}
        onChange={(event) => change({ ...details, summary: event.target.value })} /></label>
      <SceneGroupField key={JSON.stringify([group, resetCount])} scenes={game.scenes ?? []} value={details.group} disabled={saving}
        onChange={(value) => change({ ...details, group: value })} />
      <SelectField label="Location" value={details.locationId ?? ''}
        onValueChange={(value) => change({ ...details, locationId: value || undefined })}
        options={[{ value: '', label: 'None' },
          ...(game.catalog ?? []).filter(({ kind }) => kind === 'location').map(({ id, title }) => ({ value: id, label: title }))]} />
      </fieldset>
      </Tabs.Panel>
      <Tabs.Panel value="media" keepMounted className="scene-inspector-fields" data-inspector-section="media">
      {mediaActions}
      <SelectField label="Default background" value={details.backgroundAssetId ?? ''}
        onValueChange={(value) => change({ ...details, backgroundAssetId: value || undefined })}
        options={[{ value: '', label: 'First scene reference' },
          ...assets.filter(({ kind }) => kind === 'image').map(({ id, title }) => ({ value: id, label: title ?? id }))]} />
      <VariantsEditor assets={game.assets} value={variants} label="Scene variants" name="Scene variants"
        selectedId={variantId} key={JSON.stringify([variants, resetCount])} />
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
      </Tabs.Panel>
      <Tabs.Panel value="contents" keepMounted className="scene-inspector-fields" data-inspector-section="contents">
        {contents}
        <section className="reference-editor" aria-label="Entrances">
          <header><h3>Entrances</h3><IconButton label="Add entrance" size="icon-sm" disabled={saving}
            onClick={addEntrance}><Plus aria-hidden="true" /></IconButton></header>
          {(details.entrances ?? []).length === 0 && <p className="notice">No entrances yet.</p>}
          {(details.entrances ?? []).map((entrance) => <div key={entrance.id} className="reference-row"
            data-focused={entranceId === entrance.id} ref={entranceId === entrance.id ? entranceTarget : undefined}>
            <div>
              <label>Label<Input required value={entrance.label} onChange={(event) => changeEntrance(entrance.id, { label: event.target.value })} /></label>
              <SelectField label="Destination" value={entrance.destinationSceneId ?? ''} options={[
                { value: '', label: 'None' },
                ...(game.scenes ?? []).map(({ id, title }) => ({ value: id, label: title })),
              ]} onValueChange={(value) => changeEntrance(entrance.id, { destinationSceneId: value || undefined })} />
            </div>
            <IconButton label={'Remove ' + (entrance.label || 'entrance')} size="icon-sm" variant="destructive"
              onClick={() => change({ ...details, entrances: (details.entrances ?? []).filter(({ id }) => id !== entrance.id) })}>
              <Trash2 aria-hidden="true" />
            </IconButton>
          </div>)}
        </section>
        <details className="scene-details" ref={advanced}><summary>Advanced scene data</summary>
          {placedPart && <p className="notice">{placedPart.label}</p>}
          {([['Actors', actors], ['Props', props], ['Entry effects', onEnter]] as const).map(([label, value]) =>
            <label key={label}>{label}<Textarea className="content-json" name={label} spellCheck={false} rows={4}
              key={JSON.stringify([value, resetCount])} defaultValue={JSON.stringify(value ?? [], null, 2)} /></label>)}
        </details>
      </Tabs.Panel>
      <div className="scene-inspector-footer">
        {notice && (notice.error ? <ErrorAlert>{notice.text}</ErrorAlert> : <p className="notice" role="status">{notice.text}</p>)}
        <div className="hotspot-list">
        <Button type="submit" disabled={saving}>{saving ? <Spinner /> : <Save aria-hidden="true" />}{saving ? 'Saving…' : 'Save scene'}</Button>
        <Button type="button" variant="ghost" size="sm" disabled={saving}
          onClick={() => { setDraft(undefined); setNotice(undefined); setResetCount((count) => count + 1); }}><RotateCcw aria-hidden="true" />Reset</Button>
        </div>
      </div>
    </form>
  </Tabs.Root>;
}
