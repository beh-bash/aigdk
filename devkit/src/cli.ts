import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createGame, gameDirectory, validateGame } from './project.ts';
import { zipBuild } from './archive.ts';
import { writeLauncher } from './launcher.ts';
import { startGameDev } from './game-dev.ts';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const [command, ...args] = process.argv.slice(2);
const usage = {
  launcher: 'pnpm game:launcher',
  create: 'pnpm game:create <id> [--title <title>]',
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
      ...(action === 'create' && { title: { type: 'string' } }),
      ...(action === 'dev' && { port: { type: 'string' } }),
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
  const [id] = positionals;
  if (!id || positionals.length !== 1) throw new Error(usage[action]);
  if (action === 'create') {
    const directory = await createGame(repository, id, typeof values.title === 'string' ? values.title : id);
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
