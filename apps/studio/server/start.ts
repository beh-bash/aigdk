import { realpath } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { studioUrl } from './address.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const healthUrl = new URL('/api/studio/health', studioUrl);

async function isRunning(workspace: string): Promise<boolean> {
  const occupied = new Error(`Studio cannot use ${studioUrl} because it belongs to another service or checkout.`);
  let response: Response;
  try {
    response = await fetch(healthUrl, { redirect: 'error', signal: AbortSignal.timeout(1200) });
  } catch (error) {
    const cause = error instanceof Error ? error.cause as NodeJS.ErrnoException | undefined : undefined;
    if (cause?.code === 'ECONNREFUSED') return false;
    throw occupied;
  }
  if (!response.ok) throw occupied;
  const health = await response.json().catch(() => null);
  if (health?.application !== 'aigdk-studio' || typeof health.workspace !== 'string' ||
    relative(workspace, health.workspace) !== '') throw occupied;
  return true;
}

async function main(): Promise<void> {
  if (process.argv.length > 2) throw new Error(`Studio always uses ${studioUrl}. Run pnpm studio without options.`);
  const workspace = await realpath(resolve(root, '../..'));
  if (await isRunning(workspace)) {
    console.log(studioUrl);
    return;
  }

  const server = await createServer({ root });
  try {
    await server.listen();
    console.log(studioUrl);
  } catch (error) {
    await server.close();
    // Another chat may have won the race to bind the fixed port.
    for (let attempt = 0; attempt < 5; attempt++) {
      if (await isRunning(workspace)) {
        console.log(studioUrl);
        return;
      }
      await setTimeout(100);
    }
    throw error;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
