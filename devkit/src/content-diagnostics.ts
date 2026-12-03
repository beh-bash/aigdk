import type { AssetManifest, ContentCatalog, ContentRecord, GameCondition, GameEffect, ProjectDiagnostic, RecordLink, SceneManifest } from '@aigdk/schemas';

type ReferenceDestination = Exclude<RecordLink, { kind: 'hotspot' }>;
export type ContentReference = { from: RecordLink; to: ReferenceDestination; title: string };

export function contentReferences(catalog: ContentCatalog, scenes: SceneManifest | null): ContentReference[] {
  const references = new Map<string, ContentReference>();
  inspectContent(catalog, scenes, null, (reference) => references.set(JSON.stringify([reference.from, reference.to]), reference));
  return [...references.values()];
}

export function contentDiagnostics(catalog: ContentCatalog, scenes: SceneManifest | null, assets: AssetManifest | null): ProjectDiagnostic[] {
  return inspectContent(catalog, scenes, assets);
}

function inspectContent(catalog: ContentCatalog, scenes: SceneManifest | null, assets: AssetManifest | null,
  addReference?: (reference: ContentReference) => void): ProjectDiagnostic[] {
  const records = new Map(catalog.map((record) => [record.id, record]));
  const sceneRecords = new Map(scenes?.map((entry) => [entry.id, entry]));
  const media = new Map(assets?.map((asset) => [asset.id, asset.kind]));
  const issues: ProjectDiagnostic[] = [];

  function checker(target: RecordLink, title: string) {
    const issue = (message: string) => issues.push({ target, message: title + ': ' + message });
    return {
      issue,
      record(id: string, ...kinds: ContentRecord['kind'][]) {
        addReference?.({ from: target, to: { kind: 'content', contentId: id }, title });
        const entry = records.get(id);
        if (!entry || !kinds.includes(entry.kind)) issue(`"${id}" must refer to ${kinds.join(', ')}.`);
        return entry;
      },
      media(id: string, kind?: 'image' | 'audio') {
        addReference?.({ from: target, to: { kind: 'asset', assetId: id }, title });
        if (assets && (!media.has(id) || (kind && media.get(id) !== kind))) issue(`"${id}" must refer to ${kind ? 'an ' + kind : 'an asset'}.`);
      },
      scene(id: string) {
        addReference?.({ from: target, to: { kind: 'scene', sceneId: id }, title });
        if (scenes && !sceneRecords.has(id)) issue(`Scene "${id}" does not exist.`);
      },
    };
  }

  type Checker = ReturnType<typeof checker>;
  function checkEffects(check: Checker, entries: GameEffect[]) {
    for (const effect of entries) {
      if ('itemId' in effect) check.record(effect.itemId, 'item');
      if ('assetId' in effect) check.media(effect.assetId, 'audio');
      if ('sceneId' in effect) check.scene(effect.sceneId);
      if (effect.type === 'set-scene-variant' && effect.variantId &&
          !sceneRecords.get(effect.sceneId)?.variants?.some(({ id }) => id === effect.variantId)) {
        check.issue(`Scene "${effect.sceneId}" has no variant "${effect.variantId}".`);
      }
      if (effect.type === 'set-content-variant') {
        const record = check.record(effect.contentId, 'character', 'creature', 'group', 'item', 'location');
        if (record && effect.variantId && !record.variants.some(({ id }) => id === effect.variantId)) {
          check.issue(`"${effect.contentId}" has no variant "${effect.variantId}".`);
        }
      }
    }
  }
  function checkConditions(check: Checker, entries: GameCondition[]) {
    for (const condition of entries) {
      if ('itemId' in condition) check.record(condition.itemId, 'item');
      if ('puzzleId' in condition) check.record(condition.puzzleId, 'puzzle');
      if ('sceneId' in condition) check.scene(condition.sceneId);
    }
  }

  for (const record of catalog) {
    const check = checker({ kind: 'content', contentId: record.id }, record.title);
    for (const reference of record.references) check.media(reference.assetId);
    for (const variant of record.variants) check.media(variant.assetId, 'image');
    switch (record.kind) {
      case 'group':
        for (const id of record.memberIds) check.record(id, 'character', 'creature');
        break;
      case 'dialogue': {
        const lines = new Set(record.lines.map(({ id }) => id));
        const checkNext = (next: string | undefined) => {
          if (next && !lines.has(next)) check.issue(`Dialogue line "${next}" does not exist.`);
        };
        for (const line of record.lines) {
          if (line.speakerId) check.record(line.speakerId, 'character', 'group');
          if (line.voiceId) check.media(line.voiceId, 'audio');
          checkEffects(check, line.onEnter);
          for (const { actorId, variantId } of line.portraits) {
            const actor = check.record(actorId, 'character', 'creature', 'group');
            if (actor && variantId && !actor.variants.some(({ id }) => id === variantId)) {
              check.issue(`"${actorId}" has no portrait variant "${variantId}".`);
            }
          }
          checkNext(line.next);
          for (const choice of line.choices) {
            checkNext(choice.next);
            if (choice.encounterId) check.record(choice.encounterId, 'encounter');
            checkEffects(check, choice.effects);
          }
        }
        break;
      }
      case 'beat':
        checkEffects(check, record.effects);
        break;
      case 'puzzle':
        for (const step of record.steps) {
          checkConditions(check, step.conditions);
          checkEffects(check, step.effects);
        }
        break;
      case 'encounter':
        for (const { actorId } of record.participants) check.record(actorId, 'character', 'creature', 'group');
        for (const outcome of record.outcomes) checkEffects(check, outcome.effects);
        break;
    }
  }

  for (const scene of scenes ?? []) {
    const check = checker({ kind: 'scene', sceneId: scene.id }, scene.title);
    if (scene.locationId) check.record(scene.locationId, 'location');
    if (scene.backgroundAssetId) check.media(scene.backgroundAssetId, 'image');
    for (const reference of scene.references) check.media(reference.assetId);
    for (const entrance of scene.entrances) {
      if (entrance.destinationSceneId) check.scene(entrance.destinationSceneId);
    }
    for (const variant of scene.variants ?? []) check.media(variant.assetId, 'image');
    for (const prop of scene.props) {
      if (prop.itemId) check.record(prop.itemId, 'item');
      if (prop.assetId) check.media(prop.assetId, 'image');
    }
    for (const actor of scene.actors ?? []) {
      check.record(actor.actorId, 'character', 'creature', 'group');
      if (actor.assetId) check.media(actor.assetId, 'image');
    }
    checkEffects(check, scene.onEnter ?? []);
    for (const hotspot of scene.hotspots) {
      const link = checker({ kind: 'hotspot', sceneId: scene.id, hotspotId: hotspot.id }, hotspot.label);
      if (hotspot.destinationSceneId) link.scene(hotspot.destinationSceneId);
      if (hotspot.propId && !scene.props.some(({ id }) => id === hotspot.propId)) {
        link.issue(`"${hotspot.propId}" does not identify a placed prop.`);
      }
      const action = hotspot.interaction;
      if (!action) continue;
      switch (action.type) {
        case 'effects': checkEffects(link, action.effects); break;
        case 'dialogue': link.record(action.dialogueId, 'dialogue'); break;
        case 'beat': link.record(action.beatId, 'beat'); break;
        case 'encounter': link.record(action.encounterId, 'encounter'); break;
        case 'puzzle': {
          const puzzle = link.record(action.puzzleId, 'puzzle');
          if (puzzle?.kind === 'puzzle' && !puzzle.steps.some(({ id }) => id === action.stepId)) {
            link.issue(`Puzzle "${puzzle.id}" has no step "${action.stepId}".`);
          }
          break;
        }
      }
    }
  }
  return issues;
}
