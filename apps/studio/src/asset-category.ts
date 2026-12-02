import type { AssetManifest } from '@aigdk/schemas';

export const assetViews = ['files', 'image', 'audio', 'icon'] as const;
export type AssetView = (typeof assetViews)[number];

export function assetCategory(asset: AssetManifest[number]): Exclude<AssetView, 'files'> {
  if (asset.purpose === 'icon' ||
      (asset.kind === 'image' && asset.id.startsWith('icon-') && asset.sourceFiles[0] === `assets/masters/${asset.id}.svg`)) {
    return 'icon';
  }
  return asset.kind;
}
