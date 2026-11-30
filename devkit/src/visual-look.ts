import { readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameId } from '@aigdk/schemas';
import { z } from 'zod';

const library = fileURLToPath(new URL('../templates/visual-looks/', import.meta.url));
const text = z.string().trim().min(1);
const lookText = { name: text, summary: text, direction: text };
const lookTemplate = z.strictObject({ ...lookText, version: z.number().int().positive() });
export const visualDirection = z.strictObject({
  ...lookText,
  source: z.strictObject({ id: gameId, version: z.number().int().positive() }).optional(),
});

export type VisualDirection = z.infer<typeof visualDirection>;

export async function getVisualLook(id: string): Promise<VisualDirection> {
  gameId.parse(id);
  const file = join(library, `${id}.json`);
  try {
    const { version, ...look } = lookTemplate.parse(JSON.parse(await readFile(file, 'utf8')));
    return { ...look, source: { id, version } };
  } catch (error) {
    throw new Error(`Visual look "${id}": ${error instanceof Error ? error.message : error}`);
  }
}

export async function listVisualLooks() {
  const entries = await readdir(library, { withFileTypes: true });
  const ids = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => basename(entry.name, '.json')).sort();
  return Promise.all(ids.map(async (id) => {
    const { name, summary } = await getVisualLook(id);
    return { id, name, summary };
  }));
}

export async function saveVisualLook(id: string, look: { name: string; summary: string; direction: string }): Promise<void> {
  if (id === 'project') throw new Error('Choose a template ID other than "project".');
  const file = join(library, `${gameId.parse(id)}.json`);
  const template = lookTemplate.parse({ ...look, version: 1 });
  await writeFile(file, JSON.stringify(template, null, 2) + '\n', { flag: 'wx' }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'EEXIST') throw new Error(`Visual look "${id}" already exists. Choose a new ID.`);
    throw error;
  });
}
