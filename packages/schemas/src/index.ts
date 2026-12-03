import { z } from 'zod';

export const gameId = z.string().max(64).regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/)
  .refine((id) => !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(id), 'Reserved filename');

export const gameManifest = z.strictObject({
  schemaVersion: z.literal(1),
  id: gameId,
  title: z.string().trim().min(1),
  startSceneId: gameId.optional(),
});

const mediaSegment = /^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/;
const portablePath = z.string().refine(
  (path) => path.split('/').every((segment) =>
    mediaSegment.test(segment) && !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/.test(segment),
  ),
  'Use a portable lowercase relative path',
);

export const assetRecord = z.strictObject({
  id: gameId,
  kind: z.enum(['image', 'audio']),
  purpose: z.literal('icon').optional(),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().min(1).max(2000).optional(),
  provenance: z.strictObject({
    source: z.string().trim().min(1),
    rights: z.string().trim().min(1),
  }),
  runtime: portablePath.refine((path) => path.startsWith('src/assets/')).optional(),
  delivery: z.enum(['auto', 'lossless', 'original']).optional(),
  sourceFiles: z.array(portablePath.refine(
    (path) => path.startsWith('assets/masters/') || path.startsWith('assets/references/'),
  )),
}).superRefine((asset, context) => {
  if (asset.purpose === 'icon' && asset.kind !== 'image') {
    context.addIssue({ code: 'custom', path: ['purpose'], message: 'An icon must be an image asset.' });
  }
  if (asset.delivery && (asset.runtime || !asset.sourceFiles[0]?.startsWith('assets/masters/'))) {
    context.addIssue({ code: 'custom', path: ['delivery'], message: 'Managed delivery needs a primary master and no manual runtime file.' });
  }
  if (asset.delivery === 'lossless' && asset.kind !== 'image') {
    context.addIssue({ code: 'custom', path: ['delivery'], message: 'Use original delivery to keep audio unchanged.' });
  }
});
export const assetManifest = z.array(assetRecord).superRefine((records, context) => {
  const ids = new Set<string>();
  records.forEach((record, index) => {
    if (ids.has(record.id)) {
      context.addIssue({ code: 'custom', path: [index, 'id'], message: `Duplicate asset ID "${record.id}"` });
    }
    ids.add(record.id);
  });
});

export type GameManifest = z.infer<typeof gameManifest>;
export type AssetManifest = z.infer<typeof assetManifest>;

const label = z.string().trim().min(1);
const namedRecord = z.strictObject({ id: gameId, label });
const normalized = z.number().min(0).max(1);
export const hotspotRecord = namedRecord.extend({
  propId: gameId.optional(),
  destinationSceneId: gameId.optional(),
  interaction: z.lazy(() => interactionRecord).optional(),
  bounds: z.strictObject({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).optional(),
  points: z.array(z.strictObject({ x: normalized, y: normalized })).min(3).max(24).optional(),
}).refine(({ bounds, points }) => !points || !!bounds, { path: ['bounds'], message: 'A polygon requires bounds.' });

function uniqueIds<T extends { id: string }>(schema: z.ZodType<T>) {
  return z.array(schema).superRefine((records, context) => {
    const seen = new Set<string>();
    records.forEach(({ id }, index) => {
      if (seen.has(id)) context.addIssue({ code: 'custom', path: [index, 'id'], message: `Duplicate ID "${id}"` });
      seen.add(id);
    });
  });
}

const referenceList = z.array(z.strictObject({ assetId: gameId, role: label })).default([]);

export const conditionRecord = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('has-item'), itemId: gameId }),
  z.strictObject({ type: z.literal('flag'), id: gameId, value: z.boolean() }),
  z.strictObject({ type: z.literal('puzzle-complete'), puzzleId: gameId }),
  z.strictObject({ type: z.literal('in-scene'), sceneId: gameId }),
]);

export const effectRecord = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('give-item'), itemId: gameId }),
  z.strictObject({ type: z.literal('remove-item'), itemId: gameId }),
  z.strictObject({ type: z.literal('set-flag'), id: gameId, value: z.boolean() }),
  z.strictObject({ type: z.literal('go-to-scene'), sceneId: gameId }),
  z.strictObject({ type: z.literal('play-audio'), assetId: gameId, loop: z.boolean().optional(), volume: normalized.optional() }),
  z.strictObject({ type: z.literal('stop-audio'), assetId: gameId }),
  z.strictObject({ type: z.literal('set-scene-variant'), sceneId: gameId, variantId: gameId.nullable() }),
  z.strictObject({ type: z.literal('set-content-variant'), contentId: gameId, variantId: gameId.nullable() }),
]);

export const interactionRecord = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('effects'), effects: z.array(effectRecord) }),
  z.strictObject({ type: z.literal('puzzle'), puzzleId: gameId, stepId: gameId }),
  z.strictObject({ type: z.literal('dialogue'), dialogueId: gameId }),
  z.strictObject({ type: z.literal('beat'), beatId: gameId }),
  z.strictObject({ type: z.literal('encounter'), encounterId: gameId }),
]);

const variants = uniqueIds(namedRecord.extend({ assetId: gameId }));
const contentBase = z.strictObject({
  id: gameId,
  title: label.max(120),
  summary: label.max(3000),
  references: referenceList,
  variants: variants.default([]),
});
const dialogueLine = z.strictObject({
  id: gameId,
  text: label,
  speakerId: gameId.optional(),
  voiceId: gameId.optional(),
  portraits: z.array(z.strictObject({
    actorId: gameId, variantId: gameId.optional(), position: z.enum(['left', 'center', 'right']),
  })).max(3).refine((items) => new Set(items.map(({ position }) => position)).size === items.length, 'Use one portrait per position.').default([]),
  onEnter: z.array(effectRecord).default([]),
  next: gameId.optional(),
  choices: uniqueIds(z.strictObject({
    id: gameId, text: label, next: gameId.optional(), encounterId: gameId.optional(), effects: z.array(effectRecord).default([]),
  }).refine((choice) => !(choice.next && choice.encounterId), 'Choose a next line or an encounter.')).default([]),
});

export const contentRecord = z.discriminatedUnion('kind', [
  contentBase.extend({ kind: z.literal('location') }),
  contentBase.extend({ kind: z.literal('character') }),
  contentBase.extend({ kind: z.literal('creature') }),
  contentBase.extend({ kind: z.literal('group'), memberIds: z.array(gameId).default([]) }),
  contentBase.extend({ kind: z.literal('item'), portable: z.boolean().default(false) }),
  contentBase.extend({ kind: z.literal('dialogue'), lines: uniqueIds(dialogueLine).default([]) }),
  contentBase.extend({ kind: z.literal('beat'), effects: z.array(effectRecord).default([]) }),
  contentBase.extend({ kind: z.literal('puzzle'), steps: uniqueIds(z.strictObject({
    id: gameId, label, conditions: z.array(conditionRecord).default([]), effects: z.array(effectRecord).default([]),
    completes: z.boolean().default(false),
  })).default([]) }),
  contentBase.extend({ kind: z.literal('encounter'),
    participants: z.array(z.strictObject({
      actorId: gameId, role: z.enum(['opponent', 'ally', 'bystander']), count: z.number().int().min(1).max(100),
    })).default([]),
    outcomes: uniqueIds(z.strictObject({
      id: gameId, label, effects: z.array(effectRecord).default([]),
    })).default([]),
  }),
]);
export const contentCatalog = uniqueIds(contentRecord);

export type ContentRecord = z.infer<typeof contentRecord>;
export type ContentInput = z.input<typeof contentRecord>;
export type ContentCatalog = z.infer<typeof contentCatalog>;
export type GameCondition = z.infer<typeof conditionRecord>;
export type GameEffect = z.infer<typeof effectRecord>;
export type GameInteraction = z.infer<typeof interactionRecord>;

export const sceneRecord = z.strictObject({
  id: gameId,
  title: label,
  summary: label,
  group: label.max(80).optional(),
  locationId: gameId.optional(),
  backgroundAssetId: gameId.optional(),
  onEnter: z.array(effectRecord.refine(({ type }) => type !== 'go-to-scene', 'Scene entry cannot redirect to another scene.')).optional(),
  actors: uniqueIds(namedRecord.extend({ actorId: gameId, assetId: gameId.optional() })).optional(),
  variants: variants.optional(),
  entrances: uniqueIds(namedRecord.extend({ destinationSceneId: gameId.optional() })),
  props: uniqueIds(namedRecord.extend({ assetId: gameId.optional(), itemId: gameId.optional() })),
  references: z.array(z.strictObject({ assetId: gameId, role: label })),
  hotspots: uniqueIds(hotspotRecord),
});
export const sceneManifest = uniqueIds(sceneRecord);
export const sceneDetails = sceneRecord.pick({
  title: true, summary: true, group: true, references: true, locationId: true, backgroundAssetId: true,
  onEnter: true, actors: true, variants: true,
}).extend({ props: sceneRecord.shape.props.optional(), entrances: sceneRecord.shape.entrances.optional() });

export type SceneManifest = z.infer<typeof sceneManifest>;
export type SceneDetails = z.infer<typeof sceneDetails>;

export type RecordLink =
  | { kind: 'asset'; assetId: string }
  | { kind: 'content'; contentId: string }
  | { kind: 'scene'; sceneId: string }
  | { kind: 'hotspot'; sceneId: string; hotspotId: string };

export interface ProjectDiagnostic {
  message: string;
  target?: RecordLink;
}
