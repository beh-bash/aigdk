import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import type { AssetManifest } from '@aigdk/schemas';
import sharp from 'sharp';
import { resolveAssetFile } from './project.ts';
import { validateIconSvg } from './icon-svg.ts';

type Asset = AssetManifest[number];
const run = promisify(execFile);
const pending = new Map<string, Promise<string | undefined>>();
let audioEncoder: Promise<string | undefined> | undefined;

async function encodeAudio(source: string, output: string) {
  await run('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file',
    '-f', 'wav', '-i', source, '-map', '0:a:0', '-map_metadata', '-1', '-c:a', 'libopus',
    '-b:a', '96k', '-vbr', 'on', '-f', 'ogg', output], { windowsHide: true, timeout: 120000 });
}

export async function deliveryFile(directory: string, asset: Asset): Promise<string | undefined> {
  const master = asset.delivery ? asset.sourceFiles[0] : asset.runtime;
  if (!master) return undefined;
  const source = await resolveAssetFile(directory, master);
  const extension = extname(master);
  if (extension === '.svg') validateIconSvg(await readFile(source));
  if (!asset.delivery || asset.delivery === 'original') return source;
  const image = asset.kind === 'image' && ['.png', '.jpg', '.jpeg'].includes(extension);
  const largeWave = asset.kind === 'audio' && extension === '.wav' && (await lstat(source)).size > 128 * 1024;
  if (!image && !largeWave) return source;
  const encoder = image ? JSON.stringify(sharp.versions) : await (audioEncoder ??= run('ffmpeg',
    ['-hide_banner', '-encoders'], { windowsHide: true, timeout: 5000 }).then(({ stdout }) =>
    /\blibopus\b/.test(stdout) ? stdout : undefined, () => undefined));
  if (!encoder) return source;
  const data = await readFile(source);
  const hash = createHash('sha256').update(JSON.stringify(['aigdk-media-v1', asset.delivery, extension, encoder])).update(data).digest('hex');
  const cache = join(directory, '.cache', 'aigdk-media');
  for (const folder of [join(directory, '.cache'), cache]) {
    await mkdir(folder).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'EEXIST') throw error; });
    if (!(await lstat(folder)).isDirectory()) throw new Error('Expected a local media cache directory.');
  }
  const output = join(cache, hash + (image ? '.webp' : '.ogg'));
  const skipped = join(cache, hash + '.original');
  const operation = pending.get(output) ?? (async () => {
    const exists = async (file: string) => (await lstat(file).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    }))?.isFile();
    if (await exists(output)) return output;
    if (await exists(skipped)) return undefined;
    const temp = join(cache, hash + '-' + randomUUID() + '.tmp');
    try {
      if (image) {
        const input = sharp(data, { animated: true });
        const metadata = await input.metadata();
        // Preserve formats with multiple frames and let their original decoder handle playback.
        if ((metadata.pages ?? 1) <= 1) {
          const lossless = asset.delivery === 'lossless' || (metadata.hasAlpha && !(await input.stats()).isOpaque);
          const webp = await input.autoOrient().webp({ lossless, quality: 90, effort: 5 }).toBuffer();
          if (webp.length < data.length) await writeFile(temp, webp, { flag: 'wx' });
        }
      } else {
        const input = temp + '.wav';
        await writeFile(input, data, { flag: 'wx' });
        try { await encodeAudio(input, temp); } finally { await rm(input, { force: true }); }
      }
      if (await exists(temp) && (await lstat(temp)).size < data.length) {
        await rename(temp, output);
        return output;
      }
      await writeFile(skipped, '', { flag: 'a' });
      return undefined;
    } finally {
      await rm(temp, { force: true });
    }
  })().finally(() => pending.delete(output));
  pending.set(output, operation);
  return await operation ?? source;
}
