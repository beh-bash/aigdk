import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createGame, gameDirectory, readGameVisualDirection, sceneBrief, validateGame } from './project.ts';
import { zipBuild } from './archive.ts';
import { writeLauncher } from './launcher.ts';
import { startGameDev } from './game-dev.ts';
import { buildImagePrompt, imageRatio, imageShot } from './image-prompt.ts';
import { getVisualLook, listVisualLooks, saveVisualLook } from './visual-look.ts';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const [command, ...args] = process.argv.slice(2);
const usage = {
  'image-prompt': `pnpm image:prompt <brief.txt> [--game <id> | --look <template-id|project>] [--shot ${imageShot.options.join('|')}] [--ratio ${imageRatio.options.join('|')}] [--tall]`,
  'look-list': 'pnpm look:list',
  'look-save': 'pnpm look:save <template-id> --title <name> --summary <summary> --look-file <direction.txt>',
  'scene-brief': 'pnpm scene:brief <game-id> <scene-id>',
  launcher: 'pnpm game:launcher',
  create: 'pnpm game:create <id> [--title <title>] [--look <template-id> | --look-file <direction.txt>]',
  dev: 'pnpm game:dev <id> [--port <port>]',
  validate: 'pnpm game:validate <id>',
  test: 'pnpm game:test <id>',
  build: 'pnpm game:build <id>',
  export: 'pnpm game:export <id>',
} as const;

function runGame(id: string, script: string, args: string[] = []): Promise<void> {
  const pnpm = process.env.npm_execpath;
  if (!pnpm) throw new Error('Run this command from the workspace with pnpm.');
  const launcher = /\.(?:cjs|mjs|js)$/i.test(pnpm) ? [process.execPath, pnpm] : [pnpm];
  const [executable, ...prefix] = launcher as [string, ...string[]];
  return new Promise((resolve, reject) => {
    const child = spawn(executable, [...prefix, '--filter', `@aigdk-game/${id}`, '--fail-if-no-match',
      'run', script, ...args], { cwd: repository, stdio: 'inherit', windowsHide: true });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`Game ${script} ended with ${signal ?? `exit code ${code}`}.`));
    });
  });
}

async function exportGame(id: string): Promise<void> {
  const directory = await gameDirectory(repository, id);
  const temporary = await mkdtemp(join(directory, '.aigdk-export-'));
  try {
    const build = join(temporary, 'build');
    const archive = join(temporary, 'game.zip');
    await runGame(id, 'build', ['--outDir', build]);
    await zipBuild(build, archive);
    const exports = join(repository, 'exports');
    const destination = join(exports, `${id}.zip`);
    await mkdir(exports, { recursive: true });
    await rename(archive, destination);
    console.log(destination);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  if (!command || !Object.hasOwn(usage, command)) {
    throw new Error(Object.values(usage).join('\n'));
  }
  const action = command as keyof typeof usage;
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      ...((action === 'create' || action === 'look-save') && { title: { type: 'string' }, 'look-file': { type: 'string' } }),
      ...(action === 'look-save' && { summary: { type: 'string' } }),
      ...(action === 'dev' && { port: { type: 'string' } }),
      ...((action === 'create' || action === 'image-prompt') && { look: { type: 'string' } }),
      ...(action === 'image-prompt' && {
        game: { type: 'string' },
        shot: { type: 'string' },
        ratio: { type: 'string' },
        tall: { type: 'boolean' },
      }),
    },
  });
  if (values.help) {
    console.log(usage[action]);
    return;
  }
  if (action === 'launcher') {
    if (positionals.length) throw new Error(usage.launcher);
    console.log(await writeLauncher(repository));
    return;
  }
  if (action === 'look-list') {
    if (positionals.length) throw new Error(usage[action]);
    for (const { id, name, summary } of await listVisualLooks()) {
      console.log(`${id} (${name})  ${summary}`);
    }
    return;
  }
  const [target, sceneId] = positionals;
  if (action === 'scene-brief') {
    if (!target || !sceneId || positionals.length !== 2) throw new Error(usage[action]);
    console.log(JSON.stringify(await sceneBrief(repository, target, sceneId), null, 2));
    return;
  }
  if (!target || positionals.length !== 1) throw new Error(usage[action]);
  if (action === 'image-prompt') {
    const shot = imageShot.optional().safeParse(values.shot);
    const ratio = imageRatio.optional().safeParse(values.ratio);
    if (!shot.success || !ratio.success || (values.game !== undefined && values.look !== undefined)) {
      throw new Error(usage[action]);
    }
    let direction: string | undefined;
    if (typeof values.game === 'string') {
      direction = (await readGameVisualDirection(repository, values.game)).direction;
    } else if (values.look !== 'project') {
      direction = (await getVisualLook(typeof values.look === 'string' ? values.look : 'casual-photo')).direction;
    }
    console.log(buildImagePrompt(await readFile(target, 'utf8'), {
      ...(direction && { direction }),
      ...(shot.data && { shot: shot.data }),
      ...(ratio.data && { ratio: ratio.data }),
      ...(values.tall === true && { tall: true }),
    }));
    return;
  }
  if (action === 'look-save') {
    const { title, summary, 'look-file': file } = values;
    if (typeof title !== 'string' || typeof summary !== 'string' || typeof file !== 'string') {
      throw new Error(usage[action]);
    }
    await saveVisualLook(target, { name: title, summary, direction: await readFile(file, 'utf8') });
    console.log(`Saved visual look "${target}".`);
    return;
  }
  const id = target;
  if (action === 'create') {
    const file = values['look-file'];
    if (values.look !== undefined && file !== undefined) throw new Error(usage[action]);
    const look = typeof file === 'string'
      ? { name: 'Custom', summary: 'Project-defined look', direction: await readFile(file, 'utf8') }
      : typeof values.look === 'string' ? await getVisualLook(values.look) : undefined;
    const directory = await createGame(repository, id, typeof values.title === 'string' ? values.title : id, look);
    console.log(`Created ${directory}\nRun pnpm install, then pnpm game:dev ${id}.`);
    return;
  }

  if (action === 'dev') {
    const port = values.port;
    if (port !== undefined && (typeof port !== 'string' || !/^\d+$/.test(port) ||
      Number(port) < 1 || Number(port) > 65535)) {
      throw new Error('Port must be an integer from 1 to 65535.');
    }
    console.log(await startGameDev(repository, id, port === undefined ? undefined : Number(port)));
    return;
  }

  await validateGame(repository, id);
  switch (action) {
    case 'validate':
      console.log(`Validated ${id}.`);
      break;
    case 'export':
      await exportGame(id);
      break;
    default:
      await runGame(id, action);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
