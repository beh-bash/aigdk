import type { ContentCatalog, ContentRecord, GameCondition, GameEffect, GameInteraction, SceneManifest } from '@aigdk/schemas';

type ActiveRecord = { kind: 'dialogue'; id: string; lineId: string } | { kind: 'encounter'; id: string };
type AudioCue = Extract<GameEffect, { type: 'play-audio' | 'stop-audio' }>;
type Variants = Readonly<Record<string, string | null | undefined>>;

export interface GameState {
  sceneId: string;
  inventory: readonly string[];
  flags: Readonly<Record<string, boolean | undefined>>;
  completedPuzzles: readonly string[];
  active?: ActiveRecord | undefined;
  sceneVariants: Variants;
  contentVariants: Variants;
}

export interface GameUpdate {
  state: GameState;
  cues: readonly AudioCue[];
}

export function createGameRuntime(scenes: SceneManifest, catalog: ContentCatalog) {
  const sceneById = new Map(scenes.map((scene) => [scene.id, scene]));
  const records = new Map(catalog.map((record) => [record.id, record]));

  function enterScene(sceneId: string, state: GameState): GameUpdate {
    const scene = sceneById.get(sceneId);
    if (!scene) return { state, cues: [] };
    return applyEffects({ ...state, sceneId }, scene.onEnter ?? [], false);
  }

  function start(sceneId: string): GameUpdate {
    if (!sceneById.has(sceneId)) throw new Error(`Unknown starting scene "${sceneId}".`);
    return enterScene(sceneId, { sceneId, inventory: [], flags: {}, completedPuzzles: [], sceneVariants: {}, contentVariants: {} });
  }

  function meets(state: GameState, condition: GameCondition): boolean {
    switch (condition.type) {
      case 'has-item': return state.inventory.includes(condition.itemId);
      case 'flag': return (Object.hasOwn(state.flags, condition.id) && state.flags[condition.id] === true) === condition.value;
      case 'puzzle-complete': return state.completedPuzzles.includes(condition.puzzleId);
      case 'in-scene': return state.sceneId === condition.sceneId;
    }
  }

  function applyEffects(initial: GameState, effects: readonly GameEffect[], allowTravel = true): GameUpdate {
    let state = initial;
    const cues: AudioCue[] = [];
    for (const effect of effects) {
      switch (effect.type) {
        case 'give-item':
          if (!state.inventory.includes(effect.itemId)) state = { ...state, inventory: [...state.inventory, effect.itemId] };
          break;
        case 'remove-item':
          if (state.inventory.includes(effect.itemId)) state = { ...state, inventory: state.inventory.filter((id) => id !== effect.itemId) };
          break;
        case 'set-flag':
          state = { ...state, flags: { ...state.flags, [effect.id]: effect.value } };
          break;
        case 'go-to-scene':
          if (allowTravel) {
            const entered = enterScene(effect.sceneId, state);
            state = entered.state;
            cues.push(...entered.cues);
          }
          break;
        case 'set-scene-variant':
          state = { ...state, sceneVariants: { ...state.sceneVariants, [effect.sceneId]: effect.variantId } };
          break;
        case 'set-content-variant':
          state = { ...state, contentVariants: { ...state.contentVariants, [effect.contentId]: effect.variantId } };
          break;
        case 'play-audio':
        case 'stop-audio':
          cues.push(effect);
          break;
      }
    }
    return { state, cues };
  }

  function showLine(state: GameState, dialogue: Extract<ContentRecord, { kind: 'dialogue' }>, lineId: string | undefined): GameUpdate {
    const line = dialogue.lines.find(({ id }) => id === lineId);
    if (!line) return { state: state.active ? { ...state, active: undefined } : state, cues: [] };
    const effects: GameEffect[] = [...line.onEnter];
    if (line.voiceId) effects.push({ type: 'play-audio', assetId: line.voiceId });
    return applyEffects({ ...state, active: { kind: 'dialogue', id: dialogue.id, lineId: line.id } }, effects);
  }

  function interact(state: GameState, action: GameInteraction): GameUpdate {
    if (state.active) return { state, cues: [] };
    switch (action.type) {
      case 'effects': return applyEffects(state, action.effects);
      case 'puzzle': {
        const puzzle = records.get(action.puzzleId);
        const step = puzzle?.kind === 'puzzle' ? puzzle.steps.find(({ id }) => id === action.stepId) : undefined;
        if (!step || state.completedPuzzles.includes(action.puzzleId) || !step.conditions.every((condition) => meets(state, condition))) {
          return { state, cues: [] };
        }
        const next = step.completes ? { ...state, completedPuzzles: [...state.completedPuzzles, action.puzzleId] } : state;
        return applyEffects(next, step.effects);
      }
      case 'dialogue': {
        const dialogue = records.get(action.dialogueId);
        if (dialogue?.kind === 'dialogue') return showLine(state, dialogue, dialogue.lines[0]?.id);
        break;
      }
      case 'beat': {
        const beat = records.get(action.beatId);
        if (beat?.kind === 'beat') return applyEffects(state, beat.effects);
        break;
      }
      case 'encounter': {
        const encounter = records.get(action.encounterId);
        if (encounter?.kind === 'encounter') return { state: { ...state, active: { kind: 'encounter', id: encounter.id } }, cues: [] };
        break;
      }
    }
    return { state, cues: [] };
  }

  function clickHotspot(state: GameState, hotspotId: string): GameUpdate {
    const hotspot = sceneById.get(state.sceneId)?.hotspots.find(({ id }) => id === hotspotId);
    if (state.active || !hotspot?.bounds) return { state, cues: [] };
    if (hotspot.interaction) return interact(state, hotspot.interaction);
    return hotspot.destinationSceneId ? enterScene(hotspot.destinationSceneId, state) : { state, cues: [] };
  }

  function contentAsset(state: GameState, id: string, variantId = Object.hasOwn(state.contentVariants, id) ? state.contentVariants[id] : undefined): string | undefined {
    const record = records.get(id);
    return (record?.variants.find((item) => item.id === variantId) ?? record?.variants[0])?.assetId;
  }

  function backgroundAsset(state: GameState): string | undefined {
    const scene = sceneById.get(state.sceneId);
    const variantId = Object.hasOwn(state.sceneVariants, state.sceneId) ? state.sceneVariants[state.sceneId] : undefined;
    return scene?.variants?.find(({ id }) => id === variantId)?.assetId ?? scene?.backgroundAssetId ?? scene?.references[0]?.assetId;
  }

  function dialogueView(state: GameState) {
    const active = state.active;
    const dialogue = active?.kind === 'dialogue' ? records.get(active.id) : undefined;
    if (active?.kind !== 'dialogue' || dialogue?.kind !== 'dialogue') return;
    const line = dialogue.lines.find(({ id }) => id === active.lineId);
    if (!line) return;
    return {
      line,
      speaker: line.speakerId ? records.get(line.speakerId)?.title : undefined,
      portraits: line.portraits.map(({ actorId, variantId, position }) => ({
        assetId: contentAsset(state, actorId, variantId), position,
        name: records.get(actorId)?.title ?? actorId,
      })),
    };
  }

  function advanceDialogue(state: GameState, choiceId?: string): GameUpdate {
    const active = state.active;
    const dialogue = active?.kind === 'dialogue' ? records.get(active.id) : undefined;
    if (active?.kind !== 'dialogue' || dialogue?.kind !== 'dialogue') return { state, cues: [] };
    const index = dialogue.lines.findIndex(({ id }) => id === active.lineId);
    const line = dialogue.lines[index];
    if (!line) return { state, cues: [] };
    const choice = line.choices.find(({ id }) => id === choiceId);
    if (line.choices.length > 0 && !choice) return { state, cues: [] };
    if (choiceId && !choice) return { state, cues: [] };
    const spoken = line.voiceId ? [{ type: 'stop-audio', assetId: line.voiceId } as const] : [];
    const changed = applyEffects(state, choice?.effects ?? []);
    if (choice?.encounterId) {
      const next = interact({ ...changed.state, active: undefined }, { type: 'encounter', encounterId: choice.encounterId });
      return { state: next.state, cues: [...spoken, ...changed.cues, ...next.cues] };
    }
    const next = showLine(changed.state, dialogue, choice ? choice.next : line.next ?? dialogue.lines[index + 1]?.id);
    return { state: next.state, cues: [...spoken, ...changed.cues, ...next.cues] };
  }

  function encounterView(state: GameState) {
    const record = state.active?.kind === 'encounter' ? records.get(state.active.id) : undefined;
    return record?.kind === 'encounter' ? record : undefined;
  }

  function resolveEncounter(state: GameState, outcomeId: string): GameUpdate {
    const outcome = encounterView(state)?.outcomes.find(({ id }) => id === outcomeId);
    if (!outcome) return { state, cues: [] };
    return applyEffects({ ...state, active: undefined }, outcome.effects);
  }

  return { start, enterScene, interact, clickHotspot, applyEffects, backgroundAsset, contentAsset, dialogueView, advanceDialogue, encounterView, resolveEncounter };
}
