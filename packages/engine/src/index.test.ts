import { describe, expect, it } from 'vitest';
import { contentCatalog, sceneManifest } from '@aigdk/schemas';
import { createGameRuntime } from './index.ts';

const scenes = sceneManifest.parse([
  { id: 'hall', title: 'Hall', summary: 'A hall with doors.', props: [], entrances: [],
    references: [{ assetId: 'hall-plate', role: 'background' }],
    variants: [{ id: 'broken', label: 'Broken windows', assetId: 'broken-plate' }],
    hotspots: [
      { id: 'window', label: 'Inspect window', bounds: { x: 0, y: 0, width: 0.5, height: 1 },
        interaction: { type: 'puzzle', puzzleId: 'window-puzzle', stepId: 'open' } },
      { id: 'talk', label: 'Speak', bounds: { x: 0.5, y: 0, width: 0.5, height: 1 },
        interaction: { type: 'dialogue', dialogueId: 'confrontation' } },
    ],
  },
  { id: 'street', title: 'Street', summary: 'A route out.', props: [], entrances: [], references: [], hotspots: [],
    onEnter: [{ type: 'play-audio', assetId: 'wind', loop: true }] },
]);
const records = contentCatalog.parse([
  { kind: 'item', id: 'lever', title: 'Lever', summary: 'A tool.', portable: true },
  { kind: 'character', id: 'guide', title: 'Guide', summary: 'A speaker.',
    variants: [
      { id: 'neutral', label: 'Neutral', assetId: 'guide-neutral' },
      { id: 'ready', label: 'Ready', assetId: 'guide-ready' },
    ] },
  { kind: 'creature', id: 'scout', title: 'Scout animal', summary: 'An animal.',
    variants: [{ id: 'ready', label: 'Ready', assetId: 'scout-ready' }] },
  { kind: 'group', id: 'rivals', title: 'Rivals', summary: 'A group.', memberIds: ['guide'] },
  { kind: 'puzzle', id: 'window-puzzle', title: 'Window', summary: 'Open the window.', steps: [
    { id: 'open', label: 'Open', conditions: [{ type: 'has-item', itemId: 'lever' }], completes: true, effects: [
      { type: 'remove-item', itemId: 'lever' },
      { type: 'set-scene-variant', sceneId: 'hall', variantId: 'broken' },
    ] },
  ] },
  { kind: 'dialogue', id: 'confrontation', title: 'Confrontation', summary: 'Speak or leave.', lines: [
    { id: 'greeting', text: 'Hold still.', speakerId: 'guide', voiceId: 'greeting-audio',
      portraits: [{ actorId: 'guide', position: 'left' }, { actorId: 'scout', position: 'right' }] },
    { id: 'decision', text: 'Make your choice.', speakerId: 'guide',
      portraits: [{ actorId: 'guide', variantId: 'ready', position: 'center' }],
      choices: [
        { id: 'stand', text: 'Stand your ground.', encounterId: 'standoff' },
        { id: 'leave', text: 'Leave.', effects: [{ type: 'go-to-scene', sceneId: 'street' }] },
      ] },
  ] },
  { kind: 'encounter', id: 'standoff', title: 'Standoff', summary: 'A group encounter.',
    participants: [{ actorId: 'rivals', role: 'opponent', count: 1 }, { actorId: 'scout', role: 'bystander', count: 2 }],
    outcomes: [{ id: 'escaped', label: 'Escaped', effects: [{ type: 'go-to-scene', sceneId: 'street' }] }] },
]);
const runtime = createGameRuntime(scenes, records);

describe('shared game runtime', () => {
  it('ignores an unplaced interaction until it has a clickable area', () => {
    const route = { id: 'exit', label: 'Exit', destinationSceneId: 'street' };
    const hall = scenes[0]!;
    const street = scenes[1]!;
    const draft = createGameRuntime([{ ...hall, hotspots: [route] }, street], records);
    const initial = draft.start('hall').state;
    expect(draft.clickHotspot(initial, 'exit').state).toBe(initial);

    const ready = createGameRuntime([{ ...hall, hotspots: [
      { ...route, bounds: { x: 0, y: 0, width: .2, height: .2 } },
    ] }, street], records);
    expect(ready.clickHotspot(initial, 'exit').state.sceneId).toBe('street');
  });

  it('requires the item, completes the puzzle once, and remembers a scene variant', () => {
    const initial = runtime.start('hall').state;
    expect(runtime.clickHotspot(initial, 'window').state).toBe(initial);
    const equipped = runtime.applyEffects(initial, [{ type: 'give-item', itemId: 'lever' }]).state;
    const opened = runtime.clickHotspot(equipped, 'window').state;
    expect(opened.inventory).toEqual([]);
    expect(opened.completedPuzzles).toEqual(['window-puzzle']);
    expect(runtime.clickHotspot(opened, 'window').state).toBe(opened);
    expect(runtime.backgroundAsset(runtime.enterScene('hall', runtime.enterScene('street', opened).state).state)).toBe('broken-plate');
  });

  it('runs dialogue with independent portraits, then hands off to an encounter or a scene', () => {
    const open = runtime.clickHotspot(runtime.start('hall').state, 'talk');
    expect(open.cues).toEqual([{ type: 'play-audio', assetId: 'greeting-audio' }]);
    expect(runtime.dialogueView(open.state)?.portraits.map(({ assetId }) => assetId)).toEqual(['guide-neutral', 'scout-ready']);
    expect(runtime.backgroundAsset(open.state)).toBe('hall-plate');
    const decision = runtime.advanceDialogue(open.state);
    expect(decision.cues).toEqual([{ type: 'stop-audio', assetId: 'greeting-audio' }]);
    expect(runtime.dialogueView(decision.state)?.portraits[0]?.assetId).toBe('guide-ready');
    expect(runtime.advanceDialogue(decision.state).state).toBe(decision.state);
    const left = runtime.advanceDialogue(decision.state, 'leave');
    expect(left.state).toMatchObject({ active: undefined, sceneId: 'street' });
    const encounter = runtime.advanceDialogue(decision.state, 'stand');
    expect(runtime.encounterView(encounter.state)?.participants[0]).toMatchObject({ actorId: 'rivals', role: 'opponent' });
    const done = runtime.resolveEncounter(encounter.state, 'escaped');
    expect(done.state).toMatchObject({ active: undefined, sceneId: 'street' });
    expect(done.cues).toEqual([{ type: 'play-audio', assetId: 'wind', loop: true }]);
  });
});
