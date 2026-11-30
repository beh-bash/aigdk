import { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { SceneDetails, SceneManifest } from '@aigdk/schemas';
import { Button } from './button.tsx';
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
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const focusedReference = useRef<HTMLDivElement>(null);
  const { title, summary, group, references } = scene;
  const current = { title, summary, group, references };
  const details = draft?.next ?? current;
  const assets = game.assets ?? [];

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

  async function save() {
    if (!draft || saving) return;
    setSaving(true);
    setNotice(undefined);
    try {
      const next = { ...draft.next, group: draft.next.group?.trim() || undefined };
      const response = await studioPost('scene-details', {
        gameId: game.id, sceneId: scene.id, details: next, previous: draft.previous,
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
    <form className="scene-inspector" aria-label="Scene settings" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <h2>Scene settings</h2>
      <label>Title<input required value={details.title} onChange={(event) => change({ ...details, title: event.target.value })} /></label>
      <label>Summary<textarea required rows={3} value={details.summary}
        onChange={(event) => change({ ...details, summary: event.target.value })} /></label>
      <label>Group<input maxLength={80} placeholder="Ungrouped" value={details.group ?? ''}
        onChange={(event) => change({ ...details, group: event.target.value })} /></label>
      <section className="reference-editor" aria-label="Asset references">
        <header>
          <h3>Asset references</h3>
          <Button variant="ghost" size="icon" aria-label="Add asset reference" disabled={!assets.length || saving}
            onClick={() => change({ ...details, references: [...details.references, { assetId: '', role: '' }] })}><Plus /></Button>
        </header>
        {details.references.map((reference, index) => (
          <div className="reference-row" key={index} data-focused={referenceIndex === index}
            ref={referenceIndex === index ? focusedReference : undefined}>
            <div>
              <label>Asset<select required value={reference.assetId}
                onChange={(event) => changeReference(index, { assetId: event.target.value })}>
                <option value="">Select an asset</option>
                {reference.assetId && !assets.some(({ id }) => id === reference.assetId) &&
                  <option value={reference.assetId}>{reference.assetId} (missing)</option>}
                {assets.map(({ id }) => <option key={id} value={id}>{id}</option>)}
              </select></label>
              <label>Role<input required value={reference.role}
                onChange={(event) => changeReference(index, { role: event.target.value })} /></label>
            </div>
            <Button variant="ghost" size="icon" aria-label={`Remove reference ${index + 1}`}
              onClick={() => change({ ...details, references: details.references.filter((_, i) => i !== index) })}><X /></Button>
          </div>
        ))}
      </section>
      {notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? 'problem' : 'notice'}>{notice.text}</p>}
      <div className="hotspot-list">
        <Button type="submit" disabled={!draft || saving}>{saving ? 'Saving…' : 'Save scene'}</Button>
        {draft && <Button variant="ghost" disabled={saving} onClick={() => { setDraft(undefined); setNotice(undefined); }}>Reset scene draft</Button>}
      </div>
    </form>
  );
}
