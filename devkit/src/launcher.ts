import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { listGames } from './project.ts';
import { listVisualLooks } from './visual-look.ts';

const template = new URL('../templates/launcher.html', import.meta.url);

function escapeHtml(text: string): string {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return text.replace(/[&<>"']/g, (character) => entities[character as keyof typeof entities]);
}

export async function writeLauncher(repository: string): Promise<string> {
  const options = (await listGames(repository)).map(({ id, title }) => {
    const label = title === id ? id : `${title} (${id})`;
    return `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`;
  });
  const looks = (await listVisualLooks()).map(({ id, name, summary }) => {
    const selected = id === 'casual-photo' ? ' selected' : '';
    return `<option value="${escapeHtml(id)}" data-summary="${escapeHtml(summary)}"${selected}>${escapeHtml(name)}</option>`;
  });
  const source = await readFile(template, 'utf8');
  const html = source
    .replace('<!-- GAME_OPTIONS -->', () => options.join('\n'))
    .replace('<!-- LOOK_OPTIONS -->', () => looks.join('\n'))
    .replace('data-requires-games', options.length ? '' : 'hidden')
    .replace('data-empty-games', options.length ? 'hidden' : '');
  const output = join(repository, 'ui-output', 'inline');
  await mkdir(output, { recursive: true });
  const path = join(output, `game-launcher-${randomUUID()}.html`);
  await writeFile(path, html, { flag: 'wx' });
  return path.replaceAll('\\', '/');
}
