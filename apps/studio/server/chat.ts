import { spawn } from 'node:child_process';
import type { ServerResponse } from 'node:http';
import { relative } from 'node:path';
import { createInterface } from 'node:readline';
import type { ChatEvent, ChatExchange, ChatHistory, ChatThread } from '../src/contracts.ts';
import { studioTitle, studioVersion } from '../studio-info.ts';

interface StoredTurn {
  items?: { type: string; text?: string; content?: { type: string; text?: string }[] }[];
}

interface StoredThread {
  id: string;
  cwd?: string;
  name?: string | null;
  preview?: string;
  ephemeral?: boolean;
  status?: { type?: string };
  turns?: StoredTurn[];
}

interface RpcResult {
  thread?: StoredThread;
  data?: unknown[];
  nextCursor?: string | null;
}

interface RpcMessage {
  id?: string | number;
  method?: string;
  error?: { code?: number; message?: string };
  result?: RpcResult;
  params?: {
    threadId?: string;
    delta?: string;
    turn?: { status: string; error?: { message?: string } | null };
    item?: { type: string };
  };
}

const clientInfo = { name: 'aigdk-studio', title: studioTitle, version: studioVersion };
const codexBinVariable = 'aigdk_codex_bin';

function openCodex(repository: string) {
  const executable = process.env[codexBinVariable] || process.env[codexBinVariable.toUpperCase()] || 'codex';
  const child = spawn(executable, ['app-server', '--listen', 'stdio://'], {
    cwd: repository, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
  });
  const lines = createInterface({ input: child.stdout });
  let error = '';
  child.on('error', (failure) => { error = failure.message; lines.close(); });
  child.stdin.on('error', () => { lines.close(); });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk: string) => {
    if (chunk.includes('Could not find home directory')) {
      error = 'Codex could not find your Windows user directory. Start Studio from your normal signed-in terminal.';
    }
  });
  return {
    lines,
    send(message: object) { child.stdin.write(JSON.stringify(message) + '\n'); },
    close() { lines.close(); child.kill(); },
    finish() {
      lines.close();
      if (child.exitCode !== null || child.signalCode !== null) return;
      child.stdin.end();
      const fallback = setTimeout(() => child.kill(), 3000);
      fallback.unref();
      child.once('exit', () => clearTimeout(fallback));
    },
    error() { return error || 'Codex disconnected. Check that the Codex CLI is installed and signed in.'; },
  };
}

function selectionMessage(text: string): Pick<ChatExchange, 'text' | 'context'> {
  const match = /^AI ?GDK Studio (?:selection|references) when this message was sent:\n([^\n]+)(?:\n\nScreenshot images follow in screenshot number order\. Marker coordinates are percentages from the image top-left\.)?\n\nUser request:\n([\s\S]*)$/.exec(text);
  if (!match?.[1] || match[2] === undefined) return { text };
  try {
    const selection = JSON.parse(match[1]) as {
      sceneId?: string; hotspot?: { label?: string }; contentTitle?: string;
      attachments?: { title?: string; note?: string }[];
    };
    const context = selection.attachments?.map(({ title, note }) => title ? title + (note ? ' — ' + note : '') : '').filter(Boolean).join('\n')
      || selection.hotspot?.label || selection.sceneId || selection.contentTitle;
    return { text: match[2], ...(context ? { context } : {}) };
  } catch { return { text }; }
}

function summary(thread: StoredThread): ChatThread {
  const preview = selectionMessage(thread.preview ?? '').text.trim();
  return { id: thread.id, title: (thread.name?.trim() || preview || 'Untitled chat').slice(0, 160) };
}

function inWorkspace(thread: StoredThread, repository: string) {
  return typeof thread.cwd === 'string' && relative(repository, thread.cwd) === '' && !thread.ephemeral;
}

function ensureWorkspace(thread: StoredThread | undefined, repository: string): StoredThread {
  if (!thread || !inWorkspace(thread, repository)) throw new Error('This chat is unavailable in the current workspace.');
  return thread;
}

class RpcError extends Error {
  constructor(readonly code: number | undefined, message: string) { super(message); }
}
class ThreadBusyError extends Error {}

async function queryCodex<T>(repository: string,
  query: (rpc: (method: string, params: object) => Promise<RpcResult>) => Promise<T>): Promise<T> {
  const connection = openCodex(repository);
  const messages = connection.lines[Symbol.asyncIterator]();
  let id = 0;
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; connection.close(); }, 15_000);
  async function rpc(method: string, params: object) {
    const request = ++id;
    connection.send({ id: request, method, params });
    while (true) {
      const next = await messages.next();
      if (next.done) throw new Error(timedOut ? 'Codex history took too long to load.' : connection.error());
      const message = JSON.parse(next.value) as RpcMessage;
      if (message.id !== request || message.method) continue;
      if (message.error) throw new RpcError(message.error.code, message.error.message ?? 'Codex rejected the history request.');
      return message.result ?? {};
    }
  }
  try {
    await rpc('initialize', { clientInfo });
    connection.send({ method: 'initialized' });
    return await query(rpc);
  } finally {
    clearTimeout(timeout);
    connection.finish();
  }
}

function exchangesFrom(turns: StoredTurn[]): ChatExchange[] {
  const exchanges: ChatExchange[] = [];
  for (const turn of turns) {
    let current: ChatExchange | undefined;
    for (const item of turn.items ?? []) {
      if (item.type === 'userMessage') {
        const content = (item.content ?? []).flatMap(({ type, text }) => type === 'text' && text ? [text] : []).join('\n');
        current = { ...selectionMessage(content), reply: '' };
        exchanges.push(current);
      }
      if (item.type === 'agentMessage' && item.text) {
        if (!current) { current = { text: '', reply: '' }; exchanges.push(current); }
        current.reply += (current.reply ? '\n\n' : '') + item.text;
      }
    }
  }
  return exchanges;
}

export class StudioChat {
  private running = false;

  list(repository: string): Promise<ChatThread[]> {
    return queryCodex(repository, async (rpc) => {
      // Match the active chat index without restoring entries from rollout logs.
      const result = await rpc('thread/list', {
        cwd: repository, limit: 20, sortKey: 'updated_at', archived: false, useStateDbOnly: true,
        sourceKinds: ['appServer', 'cli', 'vscode', 'unknown'], modelProviders: [],
      });
      const threads = new Map<string, ChatThread>();
      for (const thread of (result.data ?? []) as StoredThread[]) {
        if (inWorkspace(thread, repository) && !threads.has(thread.id)) {
          threads.set(thread.id, summary(thread));
        }
      }
      return [...threads.values()];
    });
  }

  history(repository: string, threadId: string, cursor?: string): Promise<ChatHistory> {
    return queryCodex(repository, async (rpc) => {
      const { thread } = await rpc('thread/read', { threadId });
      const selected = ensureWorkspace(thread, repository);
      try {
        const turns = await rpc('thread/turns/list', { threadId, cursor: cursor ?? null, limit: 30, itemsView: 'full', sortDirection: 'desc' });
        return { thread: summary(selected), exchanges: exchangesFrom(((turns.data ?? []) as StoredTurn[]).slice().reverse()),
          nextCursor: turns.nextCursor ?? null };
      } catch (error) {
        if (!(error instanceof RpcError) || error.code !== -32601 || cursor) throw error;
        const history = await rpc('thread/read', { threadId, includeTurns: true });
        return { thread: summary(selected), exchanges: exchangesFrom(history.thread?.turns ?? []), nextCursor: null };
      }
    });
  }

  async stream(repository: string, context: string, prompt: string, requestedThread: string | null, response: ServerResponse, images: string[] = []): Promise<void> {
    response.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' });
    const send = (event: ChatEvent) => {
      if (!response.destroyed && !response.writableEnded) response.write(JSON.stringify(event) + '\n');
    };
    if (this.running) {
      send({ type: 'error', text: 'Studio is already running a Codex turn. Wait for it to finish.' });
      response.end();
      return;
    }
    this.running = true;
    const { lines, send: rpc, close, finish, error: connectionError } = openCodex(repository);
    response.once('close', close);
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; close(); }, 15 * 60_000);
    try {
      send({ type: 'activity', text: 'Connecting to Codex…' });
      rpc({ id: 1, method: 'initialize', params: { clientInfo } });
      let threadId: string | undefined;
      for await (const line of lines) {
        const message = JSON.parse(line) as RpcMessage;
        if (message.method && message.id !== undefined) {
          rpc({ id: message.id, error: { code: -32601, message: 'Studio does not grant additional permissions or handle interactive tool requests.' } });
          continue;
        }
        if (message.error) {
          if (message.error.message?.includes('already has an active writer')) throw new ThreadBusyError();
          throw new Error(message.error.message ?? 'Codex rejected the request.');
        }
        if (message.id === 1) {
          rpc({ method: 'initialized' });
          if (requestedThread) rpc({ id: 4, method: 'thread/read', params: { threadId: requestedThread } });
          else rpc({ id: 2, method: 'thread/start', params: { cwd: repository, approvalPolicy: 'never', sandbox: 'workspace-write' } });
        } else if (message.id === 4) {
          const thread = ensureWorkspace(message.result?.thread, repository);
          if (thread.status?.type === 'active') throw new ThreadBusyError();
          rpc({ id: 2, method: 'thread/resume', params: {
            threadId: thread.id, cwd: repository, approvalPolicy: 'never', sandbox: 'workspace-write',
          } });
        } else if (message.id === 2) {
          const thread = message.result?.thread;
          if (!thread?.id) throw new Error('Codex did not return a conversation.');
          threadId = thread.id;
          const saved = summary(thread);
          send({ type: 'thread', thread: saved.title === 'Untitled chat' ? { ...saved, title: prompt.slice(0, 160) } : saved });
          rpc({ id: 3, method: 'turn/start', params: {
            threadId, cwd: repository, approvalPolicy: 'never',
            sandboxPolicy: { type: 'workspaceWrite', writableRoots: [repository], networkAccess: false },
            input: [
              { type: 'text', text: studioTitle + ' references when this message was sent:\n' + context + '\n\nUser request:\n' + prompt },
              ...images.map((url) => ({ type: 'image' as const, url })),
            ],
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
            if (turn?.status !== 'completed') throw new Error(turn?.error?.message ?? 'Codex turn ' + (turn?.status ?? 'failed') + '.');
            send({ type: 'done' });
            return;
          }
        }
      }
      throw new Error(timedOut ? 'The Codex turn timed out.' : connectionError());
    } catch (error) {
      if (error instanceof ThreadBusyError) {
        send({ type: 'error', code: 'thread-busy', text: 'Another Codex client is using this chat. Continue there or retry here when it’s available.' });
      } else {
        send({ type: 'error', text: error instanceof Error ? error.message : 'Codex failed.' });
      }
    } finally {
      clearTimeout(timeout);
      response.off('close', close);
      finish();
      response.end();
      this.running = false;
    }
  }
}
