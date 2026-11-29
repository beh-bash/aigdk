import { createWriteStream } from 'node:fs';
import { lstat, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { PassThrough } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { ZipFile } from 'yazl';

async function listBuildFiles(directory: string, prefix = ''): Promise<string[]> {
  const paths: string[] = [];
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) =>
    a.name.localeCompare(b.name, 'en'),
  )) {
    if (entry.name.includes('\\') || entry.name.includes(':')) {
      throw new Error(`Nonportable build filename "${entry.name}".`);
    }
    const path = prefix + entry.name;
    if (entry.isDirectory()) {
      paths.push(...await listBuildFiles(join(directory, entry.name), path + '/'));
    } else if (entry.isFile()) {
      paths.push(path);
    } else {
      throw new Error(`Build output contains a nonregular entry "${path}".`);
    }
  }
  return paths;
}

export async function zipBuild(build: string, archive: string): Promise<void> {
  if (!(await lstat(build)).isDirectory()) throw new Error('Expected a build directory.');
  const files = await listBuildFiles(build);
  if (!files.includes('index.html')) throw new Error('The build is missing index.html.');
  const zip = new ZipFile();
  // Yazl exposes a PassThrough, which its type declarations describe as a legacy ReadableStream.
  const stream = zip.outputStream as PassThrough;
  const output = createWriteStream(archive, { flags: 'wx' });
  let opened = false;
  output.once('open', () => { opened = true; });
  const writing = pipeline(stream, output);
  zip.on('error', (error) => stream.destroy(error));
  try {
    for (const file of files) {
      zip.addFile(join(build, file), file, { mtime: new Date('2000-01-01T00:00:00Z') });
    }
    zip.end();
    await writing;
  } catch (error) {
    stream.destroy();
    await writing.catch(() => {});
    if (opened) await rm(archive, { force: true });
    throw error;
  }
}
