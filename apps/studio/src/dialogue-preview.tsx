import { useState } from 'react';
import { createGameRuntime, type GameState } from '@aigdk/engine';
import type { ContentRecord } from '@aigdk/schemas';
import { Button } from './button.tsx';
import type { GameInspection } from './contracts.ts';

type Dialogue = Extract<ContentRecord, { kind: 'dialogue' }>;

export function DialoguePreview({ game, lines, recordId }: {
  game: GameInspection;
  lines: Dialogue['lines'];
  recordId?: string | undefined;
}) {
  const [state, setState] = useState<GameState>();
  const scenes = game.scenes ?? [];
  const catalog = game.catalog ?? [];
  let id = recordId || 'dialogue-preview';
  while (!recordId && catalog.some((record) => record.id === id)) id += '-draft';
  const runtime = createGameRuntime(scenes, [
    ...catalog.filter((record) => record.id !== id),
    { kind: 'dialogue', id, title: 'Dialogue preview', summary: '', references: [], variants: [], lines },
  ]);
  const sceneId = game.game?.startSceneId ?? scenes[0]?.id;
  const dialogue = state && runtime.dialogueView(state);
  const encounter = state && runtime.encounterView(state);
  function restart() {
    const seed = sceneId && scenes.some((scene) => scene.id === sceneId) ? runtime.start(sceneId).state : {
      sceneId: '', flags: {}, inventory: [], completedPuzzles: [], sceneVariants: {}, contentVariants: {},
    };
    setState(runtime.interact(seed, { type: 'dialogue', dialogueId: id }).state);
  }

  function media(assetId: string) {
    return '/api/studio/media/' + game.id + '/' + assetId;
  }

  return <section className="reference-editor" aria-label="Dialogue preview">
    <header>
      <h3>Dialogue preview</h3>
      <Button type="button" size="sm" variant="outline" disabled={!lines.length} onClick={restart}>
        {state ? 'Restart' : 'Play dialogue'}
      </Button>
    </header>
    {dialogue ? <>
      {dialogue.portraits.some(({ assetId }) => !!assetId) && <div className="grid grid-cols-3 gap-2">
        {(['left', 'center', 'right'] as const).map((position) => {
          const portrait = dialogue.portraits.find((entry) => entry.position === position);
          return <div key={position}>{portrait?.assetId && <img className="h-28 w-full object-contain" src={media(portrait.assetId)}
            alt={portrait.name} />}</div>;
        })}
      </div>}
      <div aria-live="polite">
        {dialogue.speaker && <strong>{dialogue.speaker}</strong>}
        <p>{dialogue.line.text}</p>
      </div>
      {dialogue.line.voiceId && <audio key={dialogue.line.id} controls src={media(dialogue.line.voiceId)} aria-label="Line voice clip" />}
      <div className="hotspot-list">
        {dialogue.line.choices.length ? dialogue.line.choices.map(({ id, text }) =>
          <Button type="button" key={id} size="sm" variant="outline"
            onClick={() => setState(runtime.advanceDialogue(state!, id).state)}>{text}</Button>)
          : <Button type="button" size="sm" variant="outline"
            onClick={() => setState(runtime.advanceDialogue(state!).state)}>Continue</Button>}
      </div>
    </> : state && <p className="notice" role="status">{encounter
      ? 'Continues to ' + encounter.title + '.'
      : state.sceneId && state.sceneId !== sceneId
        ? 'Continues in ' + (scenes.find((scene) => scene.id === state.sceneId)?.title ?? state.sceneId) + '.'
        : 'Dialogue ended.'}</p>}
  </section>;
}
