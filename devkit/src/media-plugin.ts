import { join } from 'node:path';
import { gameId } from '@aigdk/schemas';
import { normalizePath, type Plugin } from 'vite';
import { deliveryFile } from './media.ts';
import { readAsset } from './project.ts';

const specifier = 'virtual:aigdk-media/';

export function gameMedia(): Plugin {
  let root: string;
  return {
    name: 'aigdk-game-media',
    configResolved(config) { root = config.root; },
    resolveId(id) { return id.startsWith(specifier) ? '\0' + id : undefined; },
    async load(id) {
      if (!id.startsWith('\0' + specifier)) return;
      const assetId = gameId.parse(id.slice(specifier.length + 1));
      this.addWatchFile(join(root, 'content', 'assets.json'));
      const asset = await readAsset(root, assetId);
      if (!asset) throw new Error(`No asset record for "${assetId}".`);
      if (asset.sourceFiles[0]) this.addWatchFile(join(root, asset.sourceFiles[0]));
      const file = await deliveryFile(root, asset);
      if (!file) throw new Error(`Attach runtime media for "${assetId}" before importing it into the game.`);
      return 'export { default } from ' + JSON.stringify(normalizePath(file) + '?url&no-inline') + ';';
    },
    handleHotUpdate({ file, server }) {
      const path = normalizePath(file);
      if (path !== normalizePath(join(root, 'content', 'assets.json')) &&
          !path.startsWith(normalizePath(join(root, 'assets', 'masters')) + '/')) return;
      server.moduleGraph.invalidateAll();
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}
