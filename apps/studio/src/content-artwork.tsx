import { useState } from 'react';
import type { ContentRecord } from '@aigdk/schemas';
import type { GameInspection } from './contracts.ts';
import { SelectField } from './select.tsx';

export function ContentArtwork({ variants, assets, mediaUrl, index, select }: {
  variants: ContentRecord['variants'];
  assets: GameInspection['assets'];
  mediaUrl: (id: string) => string;
  index: number;
  select: (index: number) => void;
}) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const active = variants[index] ?? variants[0];
  if (!active) return null;
  const artwork = assets?.find(({ id, kind }) => id === active.assetId && kind === 'image');
  const url = artwork && (artwork.delivery || artwork.runtime || artwork.sourceFiles.length) ? mediaUrl(artwork.id) : undefined;
  return <section className="content-artwork reference-editor" aria-label="Artwork preview">
    <header><h3>Artwork preview</h3></header>
    {variants.length > 1 && <SelectField label="Preview variant" value={String(variants[index] ? index : 0)}
      options={variants.map(({ label }, i) => ({ value: String(i), label: (label || 'Untitled variant') + (i === 0 ? ' (default)' : '') }))}
      onValueChange={(value) => select(Number(value))} />}
    {url && failedUrl !== url
      ? <figure>
        <img src={url} alt={active.label || artwork?.title || 'Variant artwork'} onError={() => setFailedUrl(url)} />
        <figcaption>{artwork?.title ?? artwork?.id}</figcaption>
      </figure>
      : <p className="notice" role="status">{url ? 'Artwork preview unavailable.' : 'Choose an image for this variant.'}</p>}
  </section>;
}
