import { z } from 'zod';

export const gameId = z.string().max(64).regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/)
  .refine((id) => !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(id), 'Reserved filename');

export const gameManifest = z.strictObject({
  schemaVersion: z.literal(1),
  id: gameId,
  title: z.string().trim().min(1),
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
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().min(1).max(2000).optional(),
  provenance: z.strictObject({
    source: z.string().trim().min(1),
    rights: z.string().trim().min(1),
  }),
  runtime: portablePath.refine((path) => path.startsWith('src/assets/')).optional(),
  sourceFiles: z.array(portablePath.refine(
    (path) => path.startsWith('assets/masters/') || path.startsWith('assets/references/'),
  )),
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
  bounds: z.strictObject({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }),
  points: z.array(z.strictObject({ x: normalized, y: normalized })).min(3).max(24).optional(),
});

function uniqueIds<T extends { id: string }>(schema: z.ZodType<T>) {
  return z.array(schema).superRefine((records, context) => {
    const seen = new Set<string>();
    records.forEach(({ id }, index) => {
      if (seen.has(id)) context.addIssue({ code: 'custom', path: [index, 'id'], message: `Duplicate ID "${id}"` });
      seen.add(id);
    });
  });
}

export const sceneRecord = z.strictObject({
  id: gameId,
  title: label,
  summary: label,
  group: label.max(80).optional(),
  entrances: uniqueIds(namedRecord.extend({ destinationSceneId: gameId.optional() })),
  props: uniqueIds(namedRecord.extend({ assetId: gameId.optional() })),
  references: z.array(z.strictObject({ assetId: gameId, role: label })),
  hotspots: uniqueIds(hotspotRecord),
});
export const sceneManifest = uniqueIds(sceneRecord);
export const sceneDetails = sceneRecord.pick({ title: true, summary: true, group: true, references: true });

export type SceneManifest = z.infer<typeof sceneManifest>;
export type SceneDetails = z.infer<typeof sceneDetails>;

export type RecordLink =
  | { kind: 'asset'; assetId: string }
  | { kind: 'scene'; sceneId: string }
  | { kind: 'hotspot'; sceneId: string; hotspotId: string };

export interface ProjectDiagnostic {
  message: string;
  target?: RecordLink;
}
