import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { Popover } from '@base-ui/react/popover';
import { ArrowDown, ArrowUp, Copy, ExternalLink, History, Link2, Plus, RotateCcw, Square } from './studio-icons.tsx';
import { IconButton } from './icon-button.tsx';
import { InputGroup, InputGroupAddon, InputGroupTextarea } from './input-group.tsx';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';
import { createChatStore } from './chat-store.ts';
import { Button, buttonVariants } from './button.tsx';
import { DictationButton } from './dictation-button.tsx';
import { ScrollArea } from './scroll-area.tsx';
import type { ChatEvent, ChatExchange, ChatHistory, ChatSelection, ChatThread, GameInspection } from './contracts.ts';
import { studioPost } from './studio-api.ts';

export function StudioChat({ game, selection, onChange, active, draft }: {
  game: GameInspection;
  selection: ChatSelection;
  onChange: () => void;
  active: boolean;
  draft?: { text: string } | undefined;
}) {
  const [store] = useState(() => createChatStore(game.id));
  const { thread, prompt, withoutSelection, exchanges, running, activity,
    historyLoading, historyError, cursor, handoff, actions } = useStore(store);
  const [recentOpen, setRecentOpen] = useState(false);
  const [recent, setRecent] = useState<ChatThread[]>();
  const [recentError, setRecentError] = useState('');
  const [canJump, setCanJump] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const request = useRef<AbortController>(null);
  const historyRequest = useRef<AbortController>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const appliedDraft = useRef<{ text: string }>(null);
  const olderScroll = useRef<{ height: number; top: number }>(null);
  const follow = useRef(true);
  const scene = game.scenes?.find(({ id }) => id === selection.sceneId);
  const hotspot = scene?.hotspots.find(({ id }) => id === selection.hotspotId);
  const content = game.catalog?.find(({ id }) => id === selection.contentId);
  const context = scene ? (hotspot ? scene.title + ' / ' + hotspot.label : scene.title) : content?.title;

  const loadHistory = useCallback(async (id: string, before?: string) => {
    if (request.current) return;
    historyRequest.current?.abort();
    const controller = new AbortController();
    historyRequest.current = controller;
    actions.startHistory();
    try {
      const response = await studioPost('chat-history', { gameId: game.id, threadId: id, cursor: before }, controller.signal);
      const result = await response.json() as ChatHistory;
      if (controller.signal.aborted) return;
      if (before && scroller.current) olderScroll.current = { height: scroller.current.scrollHeight, top: scroller.current.scrollTop };
      actions.receiveHistory(result, !!before);
    } catch (error) {
      if (!controller.signal.aborted) actions.failHistory(error instanceof Error ? error.message : 'Could not load this chat.');
    } finally {
      if (historyRequest.current === controller) {
        historyRequest.current = null;
        actions.finishHistory();
      }
    }
  }, [game.id, actions]);

  const threadId = thread?.id;
  useEffect(() => {
    if (!active || !draft || appliedDraft.current === draft) return;
    appliedDraft.current = draft;
    actions.setPrompt((current) => current ? current.trimEnd() + '\n\n' + draft.text : draft.text);
    composer.current?.focus();
  }, [active, draft, actions]);
  useEffect(() => {
    if (!active || !threadId) return;
    void loadHistory(threadId);
    function refreshOnFocus() {
      if (threadId && follow.current && !historyRequest.current && !request.current) void loadHistory(threadId);
    }
    window.addEventListener('focus', refreshOnFocus);
    return () => window.removeEventListener('focus', refreshOnFocus);
  }, [active, loadHistory, threadId]);

  useEffect(() => () => {
    request.current?.abort();
    historyRequest.current?.abort();
  }, []);

  useEffect(() => {
    const element = scroller.current;
    if (!active || !element) return;
    if (olderScroll.current) {
      element.scrollTop = olderScroll.current.top + element.scrollHeight - olderScroll.current.height;
      olderScroll.current = null;
    } else if (follow.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [active, exchanges, activity]);

  useEffect(() => {
    if (!recentOpen) return;
    const controller = new AbortController();
    setRecent(undefined);
    setRecentError('');
    void studioPost('chat-history', { gameId: game.id }, controller.signal)
      .then((response) => response.json() as Promise<{ threads: ChatThread[] }>)
      .then(({ threads }) => { if (!controller.signal.aborted) setRecent(threads); })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setRecentError(error instanceof Error ? error.message : 'Could not load recent chats.');
      });
    return () => controller.abort();
  }, [recentOpen, game.id]);

  function switchChat(next: ChatThread | null) {
    setRecentOpen(false);
    if (next?.id === threadId) return;
    const pendingHistory = historyRequest.current;
    historyRequest.current = null;
    pendingHistory?.abort();
    follow.current = true;
    setCanJump(false);
    setCopyStatus('');
    actions.switchThread(next);
  }

  async function send() {
    const text = prompt.trim();
    if (!text || request.current || historyRequest.current || historyLoading || dictating) return;
    const controller = new AbortController();
    request.current = controller;
    const index = exchanges.length;
    const included = withoutSelection ? undefined : scene;
    const includedHotspot = included ? hotspot : undefined;
    const includedContent = withoutSelection ? undefined : content;
    function update(change: (turn: ChatExchange) => ChatExchange) {
      actions.updateTurn(index, change);
    }
    follow.current = true;
    setCanJump(false);
    actions.beginTurn({ text, context: included || includedContent ? context : undefined, reply: '' });
    setCopyStatus('');
    try {
      const response = await studioPost('chat', {
        gameId: game.id, sceneId: included?.id, hotspotId: includedHotspot?.id, contentId: includedContent?.id, prompt: text, threadId,
      }, controller.signal);
      const stream = response.body?.pipeThrough(new TextDecoderStream()).getReader();
      if (!stream) throw new Error('Codex did not return a message stream.');
      let buffer = '';
      let finished = false;
      while (!finished) {
        const result = await stream.read();
        if (result.done) break;
        buffer += result.value;
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line) continue;
          const event = JSON.parse(line) as ChatEvent;
          if (event.type === 'thread') actions.selectThread(event.thread);
          else if (event.type === 'delta') update((turn) => ({ ...turn, reply: turn.reply + event.text }));
          else if (event.type === 'activity') actions.setActivity(event.text);
          else if (event.type === 'error') {
            if (event.code === 'thread-busy') {
              const selectionText = included
                ? 'Scene: ' + included.title + ' (' + included.id + ')' +
                  (includedHotspot ? '\nHotspot: ' + includedHotspot.label + ' (' + includedHotspot.id + ')' : '')
                : includedContent ? 'Record: ' + includedContent.title + ' (' + includedContent.id + ')' : '';
              actions.handOffTurn(index, text, {
                message: event.text,
                text: ['Game: ' + game.title + ' (games/' + game.id + ')', selectionText, text].filter(Boolean).join('\n\n'),
              });
              return;
            }
            throw new Error(event.text);
          }
          else finished = true;
        }
      }
      if (!finished) throw new Error('The connection closed before Codex finished.');
    } catch (error) {
      update((turn) => ({ ...turn, notice: controller.signal.aborted ? 'Stopped.' :
        error instanceof Error ? error.message : 'Codex did not finish.' }));
    } finally {
      request.current = null;
      if (!controller.signal.aborted || scroller.current) {
        actions.finishTurn();
        onChange();
      }
    }
  }

  return (
    <aside className="chat-panel" aria-label="Codex chat">
      <header className="chat-header">
        <h2 title={thread?.title}>{thread?.title || 'Codex'}</h2>
        <div className="chat-tools">
          {thread && <a className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })} href={'codex://threads/' + encodeURIComponent(thread.id)}
            aria-label="Open in Codex Desktop" title="Open in Codex Desktop"><ExternalLink size={15} aria-hidden="true" /></a>}
          <Popover.Root open={recentOpen} onOpenChange={setRecentOpen}>
            <Popover.Trigger aria-label="Recent chats" title="Recent chats"
              render={<Button variant="ghost" size="icon" />} disabled={running || dictating}>
              <History aria-hidden="true" />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner align="end" sideOffset={8} className="appearance-positioner">
                <Popover.Popup className="appearance-popover chat-history">
                  <Popover.Title>Workspace chats</Popover.Title>
                  {recentError ? <ErrorAlert>{recentError}</ErrorAlert> : !recent ? <p role="status" className="inline-flex items-center gap-2"><Spinner />Loading chats…</p> :
                    !recent.length ? <p className="notice">No saved chats in this workspace.</p> :
                    <ScrollArea className="min-h-0" horizontal={false} viewport={{ 'aria-label': 'Saved chats' }}><ul>{recent.map((entry) => <li key={entry.id}>
                      <Button variant="ghost" aria-current={threadId === entry.id ? 'true' : undefined}
                        onClick={() => switchChat(entry)}>{entry.title}</Button>
                    </li>)}</ul></ScrollArea>}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <IconButton label="New chat" side="bottom" disabled={running || dictating || !thread}
            onClick={() => switchChat(null)}><Plus aria-hidden="true" /></IconButton>
        </div>
      </header>
      <div className="chat-log">
        <ScrollArea viewportRef={scroller} className="message-scroller" horizontal={false} viewport={{ 'aria-label': 'Conversation', onScroll: (event) => {
          const element = event.currentTarget;
          follow.current = element.scrollHeight - element.scrollTop - element.clientHeight < 60;
          setCanJump(!follow.current);
        } }}><div className="message-scroller-content">
          {cursor && threadId && <Button variant="ghost" disabled={historyLoading || running}
            onClick={() => void loadHistory(threadId, cursor)}>Load earlier messages</Button>}
          {historyLoading && <p className="notice" role="status">Loading conversation…</p>}
          {historyError && <div className="chat-history-error">
            <ErrorAlert>{historyError}</ErrorAlert>
            {threadId && <Button variant="outline" size="sm" onClick={() => void loadHistory(threadId)}><RotateCcw aria-hidden="true" />Retry</Button>}
          </div>}
          {!thread && !exchanges.length && !historyLoading && <p className="notice">Ask Codex to work on {game.title}.</p>}
          {exchanges.map((turn, index) => <div className="chat-turn" key={index}>
            {(turn.text || turn.context) && <div className="user-message">
              {turn.context && <small>{turn.context}</small>}
              <p>{turn.text}</p>
            </div>}
            {turn.reply && <p className="assistant-message">{turn.reply}</p>}
            {turn.notice && <p className="notice" role="status">{turn.notice}</p>}
          </div>)}
          {activity && <p className="notice" role="status">{activity}</p>}
        </div></ScrollArea>
        {canJump && <IconButton className="chat-jump" variant="outline" label="Jump to latest message" onClick={() => {
            follow.current = true;
            if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
            setCanJump(false);
          }}><ArrowDown aria-hidden="true" /></IconButton>}
      </div>
      <form className="prompt-input" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        {handoff && <div className="chat-handoff">
          <p className="notice" role="status">{handoff.message}</p>
          <Button variant="outline" onClick={() => {
            void navigator.clipboard.writeText(handoff.text).then(() => setCopyStatus('Copied.')).catch(() => {
              setCopyStatus('Could not copy automatically. The draft is still below.');
            });
          }}><Copy aria-hidden="true" />Copy prompt for Desktop</Button>
          {copyStatus && <span className="notice" role="status">{copyStatus}</span>}
        </div>}
        <InputGroup aria-label="Codex prompt">
        {context && <InputGroupAddon align="block-start"><Button variant="secondary" size="sm" className="context-chip" aria-pressed={!withoutSelection}
          onClick={actions.toggleSelection}>
          <Link2 aria-hidden="true" />
          {withoutSelection ? 'Attach selection' : 'Attached · ' + context + ' ×'}
        </Button></InputGroupAddon>}
        <InputGroupTextarea ref={composer} aria-label="Message Codex" placeholder="Ask Codex…" maxLength={4000}
          className="min-h-14 max-h-[18vh]"
          value={prompt} onChange={(event) => actions.setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send();
            }
          }} />
        <InputGroupAddon className="prompt-actions">
          <DictationButton active={active} disabled={running || historyLoading} onListening={setDictating}
            onText={(text) => actions.setPrompt((value) => (value.trimEnd() + (value.trim() ? ' ' : '') + text).slice(0, 4000))} />
          {running ? <IconButton variant="outline" size="icon-sm" label="Stop"
            onClick={() => request.current?.abort()}><Square aria-hidden="true" /></IconButton>
            : <IconButton type="submit" variant="default" size="icon-sm" label="Send"
              disabled={!prompt.trim() || historyLoading || dictating}><ArrowUp aria-hidden="true" /></IconButton>}
        </InputGroupAddon>
        </InputGroup>
      </form>
    </aside>
  );
}
