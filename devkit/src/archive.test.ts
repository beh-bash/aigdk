import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { expect, test } from 'vitest';
import { zipBuild } from './archive.ts';

test('writes a portable ZIP containing only files under the build root', async () => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'aigdk-zip-'));
  try {
    const build = join(directory, 'build');
    const archive = join(directory, 'game.zip');
    await mkdir(join(build, 'assets'), { recursive: true });
    await expect(zipBuild(build, archive)).rejects.toThrow('missing index.html');
    const index = '<script src="./assets/game.js"></script>';
    await writeFile(join(build, 'index.html'), index);
    await writeFile(join(build, 'assets/game.js'), 'console.log("fixture");');
    await writeFile(join(directory, 'AGENTS.md'), 'game instructions');

    await zipBuild(build, archive);
    await expect(zipBuild(build, archive)).rejects.toMatchObject({ code: 'EEXIST' });
    const entries = unzipSync(await readFile(archive));
    expect(Object.keys(entries).sort()).toEqual(['assets/game.js', 'index.html']);
    expect(strFromU8(entries['index.html']!)).toBe(index);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
