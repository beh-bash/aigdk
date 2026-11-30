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

export const assetManifest = z.array(z.strictObject({
  id: gameId,
  kind: z.enum(['image', 'audio']),
  provenance: z.strictObject({
    source: z.string().trim().min(1),
    rights: z.string().trim().min(1),
  }),
  runtime: portablePath.refine((path) => path.startsWith('src/assets/')).optional(),
  sourceFiles: z.array(portablePath.refine(
    (path) => path.startsWith('assets/masters/') || path.startsWith('assets/references/'),
  )),
})).superRefine((records, context) => {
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
const hotspot = namedRecord.extend({
  propId: gameId.optional(),
  bounds: z.strictObject({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }),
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

export const sceneManifest = uniqueIds(z.strictObject({
  id: gameId,
  title: label,
  summary: label,
  entrances: uniqueIds(namedRecord),
  props: uniqueIds(namedRecord),
  references: z.array(z.strictObject({ assetId: gameId, role: label })),
  hotspots: uniqueIds(hotspot),
}));

export type SceneManifest = z.infer<typeof sceneManifest>;

export type RecordLink =
  | { kind: 'asset'; assetId: string }
  | { kind: 'scene'; sceneId: string }
  | { kind: 'hotspot'; sceneId: string; hotspotId: string };

export interface ProjectDiagnostic {
  message: string;
  target?: RecordLink;
}
