import type { ContentReference } from '@aigdk/devkit/content-diagnostics';
import type { RecordLink } from '@aigdk/schemas';
import { ChevronRight } from './studio-icons.tsx';
import { Button } from './button.tsx';
import type { GameInspection } from './contracts.ts';

function key(link: RecordLink) {
  switch (link.kind) {
    case 'asset': return 'asset/' + link.assetId;
    case 'content': return 'content/' + link.contentId;
    case 'scene': return 'scene/' + link.sceneId;
    case 'hotspot': return 'hotspot/' + link.sceneId + '/' + link.hotspotId;
  }
}

export function referenceLabel(game: GameInspection, link: RecordLink) {
  const scene = 'sceneId' in link && game.scenes?.find((entry) => entry.id === link.sceneId);
  if (link.kind === 'hotspot') return [scene && scene.title,
    scene && scene.hotspots.find(({ id }) => id === link.hotspotId)?.label].filter(Boolean).join(' · ');
  if (link.kind === 'scene') return scene ? scene.title : undefined;
  if (link.kind === 'content') return game.catalog?.find(({ id }) => id === link.contentId)?.title;
  return game.assets?.find(({ id }) => id === link.assetId)?.title ?? link.assetId;
}

export function RecordReferences({ game, references, record, direction = 'incoming', empty, navigate }: {
  game: GameInspection;
  references: ContentReference[];
  record: RecordLink;
  direction?: 'incoming' | 'outgoing';
  empty?: string;
  navigate: (target: RecordLink) => void;
}) {
  const incoming = direction === 'incoming';
  const entries = new Map<string, RecordLink>();
  const recordKey = key(record);
  for (const { from, to } of references) {
    const matches = incoming ? key(to) === recordKey : key(from) === recordKey ||
      (record.kind === 'scene' && from.kind === 'hotspot' && from.sceneId === record.sceneId);
    if (!matches || (!incoming && record.kind !== 'content' && to.kind !== 'content')) continue;
    const destination = incoming ? from : to;
    entries.set(key(destination), destination);
  }
  if (!entries.size && !empty) return null;
  const heading = incoming ? 'Used by' : record.kind === 'content' ? 'References' : 'Linked content';
  return <section className="reference-editor" aria-label={heading}>
    <header><h3>{heading}</h3></header>
    {!entries.size && <p className="notice">{empty}</p>}
    <ul>{[...entries].map(([id, link]) => {
      const label = referenceLabel(game, link);
      if (!label) return null;
      return <li key={id}><Button type="button" variant="ghost" size="sm" className="inspector-record" onClick={() => navigate(link)}>
        <span className="whitespace-normal">{label}</span><ChevronRight aria-hidden="true" />
      </Button></li>;
    })}</ul>
  </section>;
}
