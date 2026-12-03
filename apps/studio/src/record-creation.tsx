import { useRef, useState } from 'react';
import { Sparkles, Upload } from './studio-icons.tsx';
import type { AssetManifest, SceneManifest } from '@aigdk/schemas';
import { mediaTypes, uploadSizeError } from './asset-upload-formats.ts';
import { Button } from './button.tsx';
import { Input, Textarea } from './form-controls.tsx';
import { SelectField } from './select.tsx';
import { SceneGroupField } from './scene-group-field.tsx';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';
import { studioPost, studioUpload } from './studio-api.ts';
import { StudioDialog } from './studio-dialog.tsx';

export type Creation =
  | { kind: 'scene'; id: string; scenes: SceneManifest }
  | { kind: 'asset'; id: string; assets: AssetManifest };

export function CreateRecord({ kind, gameId, close, created, assetKind, scenes }: {
  kind: Creation['kind'];
  gameId: string;
  assetKind: AssetManifest[number]['kind'];
  scenes: SceneManifest | undefined;
  close: () => void;
  created: (record: Creation, askCodex: boolean) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [group, setGroup] = useState<string>();
  return <StudioDialog open onOpenChange={(open) => { if (!open && !pending) close(); }}
    title={kind === 'scene' ? 'New scene' : 'New asset'}>
    <form className="scene-inspector" onSubmit={async (event) => {
      event.preventDefault();
      if (pending) return;
      const submitter = (event.nativeEvent as SubmitEvent).submitter;
      const fields = new FormData(event.currentTarget, submitter);
      const id = String(fields.get('id') ?? '').trim();
      const title = fields.get('title');
      const notes = String(fields.get('notes') ?? '').trim();
      setPending(true);
      setError('');
      try {
        const response = await studioPost(kind === 'scene' ? 'add-scene' : 'add-asset', {
          gameId, id, title,
          ...(kind === 'scene' ? { summary: notes, group: group?.trim() || undefined }
            : { kind: fields.get('type'), description: notes || undefined }),
        });
        const ask = fields.get('next') !== 'blank';
        if (kind === 'scene') {
          const { scenes } = await response.json() as { scenes: SceneManifest };
          created({ id, kind, scenes }, ask);
        } else {
          const { assets } = await response.json() as { assets: AssetManifest };
          created({ id, kind, assets }, ask);
        }
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : 'Could not save the new record.');
      } finally { setPending(false); }
    }}>
      <label>Title<Input name="title" required maxLength={120} /></label>
      <label>{kind === 'scene' ? 'Scene ID' : 'Asset ID'}
        <Input name="id" required maxLength={64} placeholder="kebab-case" pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" />
      </label>
      {kind === 'scene' ? <SceneGroupField scenes={scenes ?? []} value={group} onChange={setGroup} disabled={pending} />
        : <SelectField label="Asset type" name="type" defaultValue={assetKind}
          options={[{ value: 'image', label: 'Image' }, { value: 'audio', label: 'Audio' }]} />}
      <label>{kind === 'scene' ? 'Summary' : 'Description'}<Textarea name="notes" rows={3} maxLength={2000} required={kind === 'scene'} /></label>
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <div className="hotspot-list">
        <Button type="submit" name="next" value="codex" disabled={pending}>{pending ? <Spinner /> : <Sparkles aria-hidden="true" />}Create and draft in Codex</Button>
        <Button type="submit" name="next" value="blank" variant="outline" disabled={pending}>Create blank</Button>
      </div>
    </form>
  </StudioDialog>;
}

export type UploadResult = { assets: AssetManifest; asset: AssetManifest[number]; scenes?: SceneManifest };

export function AttachFile({ gameId, target, kind, label, uploaded }: {
  gameId: string;
  target: { asset: string } | { scene: string };
  kind: 'image' | 'audio';
  label: string;
  uploaded: (result: UploadResult) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  return <>
    <input ref={input} type="file" hidden
      accept={[...mediaTypes[kind].keys()].join(',')}
      onChange={async (event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (!file || pending) return;
        const error = uploadSizeError(file.name.slice(file.name.lastIndexOf('.')).toLowerCase(), file.size);
        if (error) { setError(error); return; }
        setPending(true);
        setError('');
        try {
          const response = await studioUpload(gameId, target, file);
          uploaded(await response.json() as UploadResult);
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : 'Could not attach the file.');
        } finally { setPending(false); }
      }} />
    <Button variant="outline" type="button" disabled={pending} onClick={() => input.current?.click()}>
      {pending ? <Spinner /> : <Upload aria-hidden="true" />}{pending ? 'Attaching…' : label}
    </Button>
    {error && <ErrorAlert>{error}</ErrorAlert>}
  </>;
}
