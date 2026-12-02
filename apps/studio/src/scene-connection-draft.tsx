import { useState } from 'react';
import type { SceneManifest } from '@aigdk/schemas';
import { Button } from './button.tsx';
import type { GameInspection } from './contracts.ts';
import { SelectField } from './select.tsx';
import { studioPost } from './studio-api.ts';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';
import { ArrowRight, Sparkles } from './studio-icons.tsx';

export type SceneConnection = { source: string; target: string };

export function SceneConnectionDraft({ game, connection, close, askCodex, saved }: {
  game: GameInspection;
  connection: SceneConnection;
  close: () => void;
  askCodex: () => void;
  saved: (scenes: SceneManifest) => void;
}) {
  const [trigger, setTrigger] = useState<string>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const source = game.scenes?.find(({ id }) => id === connection.source);
  const target = game.scenes?.find(({ id }) => id === connection.target);
  if (!source || !target) return null;
  const hotspots = source.hotspots.filter((item) => !item.interaction && (!item.destinationSceneId || item.destinationSceneId === target.id));
  const hasEntrance = source.entrances.some(({ destinationSceneId }) => destinationSceneId === target.id);
  const valid = trigger === 'entrance' ? !hasEntrance : hotspots.some(({ id }) => 'hotspot:' + id === trigger);

  return <form className="scene-inspection" aria-label="New connection" onSubmit={async (event) => {
    event.preventDefault();
    if (!trigger || !valid || pending) return;
    setPending(true);
    setError('');
    try {
      const result = await studioPost('connect-scenes', { gameId: game.id, sceneId: source.id, targetId: target.id,
        ...(trigger.startsWith('hotspot:') && { hotspotId: trigger.slice(8) }) });
      saved((await result.json() as { scenes: SceneManifest }).scenes);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save this connection.');
    } finally { setPending(false); }
  }}>
    <header className="scene-inspection-heading">
      <p>Draft</p><h2>New connection</h2>
    </header>
    <p className="flex items-center gap-2 text-sm"><span>{source.title}</span><ArrowRight aria-hidden="true" size={14} /><span>{target.title}</span></p>
    <SelectField label="Trigger" value={trigger ?? null} placeholder="Choose a trigger" disabled={pending}
      options={[
        ...(!hasEntrance ? [{ value: 'entrance', label: 'New entrance' }] : []),
        ...hotspots.map(({ id, label }) => ({ value: 'hotspot:' + id, label })),
      ]} onValueChange={(value) => { setTrigger(value); setError(''); }} />
    {hasEntrance && !hotspots.length && <p className="notice">An entrance already connects these scenes. Use Codex for a route with its own interaction.</p>}
    {error && <ErrorAlert>{error}</ErrorAlert>}
    <div className="hotspot-list">
      <Button type="submit" disabled={!valid || pending}>{pending && <Spinner />}{pending ? 'Saving…' : 'Save connection'}</Button>
      <Button type="button" variant="outline" disabled={pending} onClick={askCodex}><Sparkles aria-hidden="true" />Ask Codex</Button>
      <Button type="button" variant="ghost" disabled={pending} onClick={close}>Cancel</Button>
    </div>
  </form>;
}
