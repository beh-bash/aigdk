import type { AssetManifest } from '@aigdk/schemas';

export type AssetCategory = AssetManifest[number]['kind'] | 'icon';

export function assetCategory(asset: AssetManifest[number]): AssetCategory {
  if (asset.purpose === 'icon' ||
      (asset.kind === 'image' && asset.id.startsWith('icon-') && asset.sourceFiles[0] === `assets/masters/${asset.id}.svg`)) {
    return 'icon';
  }
  return asset.kind;
}
