import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import type { ServerResponse } from 'node:http';
import type { ChatEvent } from '../src/contracts.ts';

interface RpcMessage {
  id?: string | number;
  method?: string;
  error?: { message?: string };
  result?: {
    thread?: { id: string };
  };
  params?: {
    threadId?: string;
    delta?: string;
    turn?: { status: string; error?: { message?: string } | null };
    item?: { type: string };
  };
}

export class StudioChat {
  private sessions = new Map<string, { gameId: string; threadId: string }>();
  private running = false;

  async stream(repository: string, gameId: string, context: string, prompt: string,
    requestedSession: string | null, response: ServerResponse): Promise<void> {
    const previous = requestedSession ? this.sessions.get(requestedSession) : undefined;
    const resumable = previous?.gameId === gameId ? previous : undefined;
    const session = resumable && requestedSession ? requestedSession : randomUUID();
    response.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Studio-Session': session });
    const send = (event: ChatEvent) => {
      if (!response.destroyed && !response.writableEnded) response.write(JSON.stringify(event) + '\n');
    };
    if (this.running) {
      send({ type: 'error', text: 'Studio is already running a Codex turn. Wait for it to finish.' });
      response.end();
      return;
    }
    this.running = true;
    const child = spawn(process.env.AIGDK_CODEX_BIN || 'codex', ['app-server', '--listen', 'stdio://'], {
      cwd: repository, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
    });
    const lines = createInterface({ input: child.stdout });
    let launchError = '';
    child.on('error', (error) => { launchError = error.message; lines.close(); });
    child.stdin.on('error', () => { lines.close(); });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      if (chunk.includes('Could not find home directory')) {
        launchError = 'Codex could not find your Windows user directory. Start Studio from your normal signed-in terminal.';
      }
    });
    response.once('close', () => child.kill());
    const timeout = setTimeout(() => {
      launchError = 'The Codex turn timed out.';
      child.kill();
    }, 15 * 60_000);
    function rpc(message: object) { child.stdin.write(JSON.stringify(message) + '\n'); }
    try {
      send({ type: 'activity', text: 'Connecting to Codex…' });
      rpc({ id: 1, method: 'initialize', params: {
        clientInfo: { name: 'aigdk-studio', title: 'AIGDK Studio', version: '0.1.0' },
      } });
      let threadId: string | undefined;
      for await (const line of lines) {
        const message = JSON.parse(line) as RpcMessage;
        if (message.method && message.id !== undefined) {
          rpc({ id: message.id, error: { code: -32601, message: 'Studio does not grant additional permissions or handle interactive tool requests.' } });
          continue;
        }
        if (message.error) throw new Error(message.error.message ?? 'Codex rejected the request.');
        if (message.id === 1) {
          rpc({ method: 'initialized' });
          rpc({ id: 2, method: resumable ? 'thread/resume' : 'thread/start', params: {
            ...(resumable ? { threadId: resumable.threadId } : {}),
            cwd: repository, approvalPolicy: 'never', sandbox: 'workspace-write',
          } });
        } else if (message.id === 2) {
          threadId = message.result?.thread?.id;
          if (!threadId) throw new Error('Codex did not return a conversation.');
          this.sessions.delete(session);
          this.sessions.set(session, { gameId, threadId });
          if (this.sessions.size > 32) {
            const oldest = this.sessions.keys().next().value;
            if (oldest) this.sessions.delete(oldest);
          }
          rpc({ id: 3, method: 'turn/start', params: {
            threadId, cwd: repository, approvalPolicy: 'never',
            sandboxPolicy: { type: 'workspaceWrite', writableRoots: [repository], networkAccess: false },
            input: [{ type: 'text', text: `AIGDK Studio selection when this message was sent:\n${context}\n\nUser request:\n${prompt}` }],
          } });
          send({ type: 'activity', text: 'Codex is working…' });
        } else if (threadId && message.params?.threadId === threadId) {
          if (message.method === 'item/agentMessage/delta' && message.params.delta) {
            send({ type: 'delta', text: message.params.delta });
          }
          if (message.method === 'item/started' && message.params.item?.type === 'commandExecution') {
            send({ type: 'activity', text: 'Running a workspace command…' });
          }
          if (message.method === 'item/started' && message.params.item?.type === 'fileChange') {
            send({ type: 'activity', text: 'Updating project files…' });
          }
          if (message.method === 'turn/completed') {
            const turn = message.params.turn;
            if (turn?.status !== 'completed') throw new Error(turn?.error?.message ?? `Codex turn ${turn?.status ?? 'failed'}.`);
            send({ type: 'done' });
            return;
          }
        }
      }
      throw new Error(launchError || 'Codex disconnected. Check that the Codex CLI is installed and signed in.');
    } catch (error) {
      send({ type: 'error', text: error instanceof Error ? error.message : 'Codex failed.' });
    } finally {
      clearTimeout(timeout);
      lines.close();
      child.kill();
      response.end();
      this.running = false;
    }
  }
}
