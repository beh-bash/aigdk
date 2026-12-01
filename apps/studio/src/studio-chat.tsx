import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { Popover } from '@base-ui/react/popover';
import { ArrowDown, ArrowUp, Copy, ExternalLink, History, Plus, RotateCcw, Search, Square, X } from './studio-icons.tsx';
import { IconButton } from './icon-button.tsx';
import { InputGroup, InputGroupAddon, InputGroupTextarea } from './input-group.tsx';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';
import { createChatStore } from './chat-store.ts';
import { Button, buttonVariants } from './button.tsx';
import { DictationButton } from './dictation-button.tsx';
import { ScrollArea } from './scroll-area.tsx';
import type { ChatEvent, ChatExchange, ChatHistory, ChatReference, ChatReferenceOption, ChatSelection, ChatThread, GameInspection } from './contracts.ts';
import { studioPost } from './studio-api.ts';

export function StudioChat({ game, selection, onChange, active, draft, canMarkPoint, pointMode, pointAnnotation, onPointModeChange, onPointAnnotationHandled }: {
  game: GameInspection;
  selection: ChatSelection;
  onChange: () => void;
  active: boolean;
  draft?: { text: string } | undefined;
  canMarkPoint: boolean;
  pointMode: boolean;
  pointAnnotation: { sceneId: string; variantId?: string; x: number; y: number } | null;
  onPointModeChange: (active: boolean) => void;
  onPointAnnotationHandled: () => void;
}) {
  const [store] = useState(() => createChatStore(game.id));
  const { thread, prompt, exchanges, running, activity,
    historyLoading, historyError, cursor, handoff, actions } = useStore(store);
  const [recentOpen, setRecentOpen] = useState(false);
  const [attachmentOpen, setAttachmentOpen] = useState(false);
  const [attachmentSearch, setAttachmentSearch] = useState('');
  const [attachmentsExpanded, setAttachmentsExpanded] = useState(false);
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
  const referenceOptions: ChatReferenceOption[] = [
    ...(game.scenes ?? []).flatMap((entry) => [
      { key: 'scene:' + entry.id, label: 'Scene · ' + entry.title, reference: { kind: 'scene' as const, id: entry.id, note: '' } },
      ...(entry.variants ?? []).map((variant) => ({ key: 'variant:' + entry.id + ':' + variant.id,
        label: 'Variant · ' + entry.title + ' / ' + variant.label,
        reference: { kind: 'variant' as const, id: variant.id, sceneId: entry.id, note: '' } })),
      ...entry.hotspots.map((entryHotspot) => ({ key: 'hotspot:' + entry.id + ':' + entryHotspot.id,
        label: 'Hotspot · ' + entry.title + ' / ' + entryHotspot.label,
        reference: { kind: 'hotspot' as const, id: entryHotspot.id, sceneId: entry.id, note: '' } })),
    ]),
    ...(game.catalog ?? []).map((entry) => ({ key: 'content:' + entry.id,
      label: entry.kind.slice(0, 1).toUpperCase() + entry.kind.slice(1) + ' · ' + entry.title,
      reference: { kind: 'content' as const, id: entry.id, note: '' } })),
    ...(game.assets ?? []).map((entry) => ({ key: 'asset:' + entry.id,
      label: (entry.kind === 'image' ? 'Image' : 'Audio') + ' · ' + (entry.title ?? entry.id),
      reference: { kind: 'asset' as const, id: entry.id, note: '' } })),
  ];
  const selectionKey = selection.hotspotId && selection.sceneId ? 'hotspot:' + selection.sceneId + ':' + selection.hotspotId
    : selection.variantId && selection.sceneId ? 'variant:' + selection.sceneId + ':' + selection.variantId
      : selection.sceneId ? 'scene:' + selection.sceneId
        : selection.contentId ? 'content:' + selection.contentId
          : selection.assetId ? 'asset:' + selection.assetId : '';
  const recentStorageKey = 'aigdk-chat-recent-references:' + game.id;
  const [recentReferences, setRecentReferences] = useState<ChatReference[]>(() => {
    try { return JSON.parse(localStorage.getItem(recentStorageKey) ?? '[]') as ChatReference[]; }
    catch { return []; }
  });
  const [attachmentsByThread, setAttachmentsByThread] = useState<Record<string, ChatReference[]>>(() => {
    try { return JSON.parse(localStorage.getItem('aigdk-chat-attachments:' + game.id) ?? '{}') as Record<string, ChatReference[]>; }
    catch { return {}; }
  });
  const attachmentKey = thread?.id ?? '__draft__';
  const attachments = attachmentsByThread[attachmentKey] ?? [];
  useEffect(() => {
    try { localStorage.setItem('aigdk-chat-attachments:' + game.id, JSON.stringify(attachmentsByThread)); }
    catch { /* Keep the attachments in memory if browser storage is unavailable. */ }
  }, [attachmentsByThread, game.id]);
  function updateAttachments(next: ChatReference[] | ((current: ChatReference[]) => ChatReference[])) {
    setAttachmentsByThread((current) => ({
      ...current,
      [attachmentKey]: typeof next === 'function' ? next(current[attachmentKey] ?? []) : next,
    }));
  }
  function attachmentLabel(reference: ChatReference) {
    if (reference.kind === 'point' && reference.point) {
      const title = game.scenes?.find(({ id }) => id === reference.sceneId)?.title ?? reference.sceneId ?? 'Scene';
      return `Point · ${title} (${Math.round(reference.point.x * 100)}%, ${Math.round(reference.point.y * 100)}%)`;
    }
    return referenceOptions.find(({ reference: option }) => option.kind === reference.kind && option.id === reference.id && option.sceneId === reference.sceneId)?.label
      ?? reference.kind + ' · ' + reference.id;
  }
  function referenceIdentity(reference: ChatReference) {
    return [reference.kind, reference.sceneId ?? '', reference.id, reference.point?.x ?? '', reference.point?.y ?? ''].join(':');
  }
  function rememberReference(reference: ChatReference) {
    const recentReference = { ...reference, note: '' };
    setRecentReferences((current) => [recentReference, ...current.filter((entry) => referenceIdentity(entry) !== referenceIdentity(recentReference))].slice(0, 8));
  }
  function addReference(reference: ChatReference) {
    updateAttachments((current) => current.some((entry) => referenceIdentity(entry) === referenceIdentity(reference))
      ? current : [...current, { ...reference, note: '' }]);
    rememberReference(reference);
    setAttachmentOpen(false);
    setAttachmentSearch('');
  }
  const currentSelection = referenceOptions.find(({ key }) => key === selectionKey)?.reference;
  useEffect(() => { if (currentSelection) rememberReference(currentSelection); }, [selectionKey, game.id]);
  useEffect(() => {
    try { localStorage.setItem(recentStorageKey, JSON.stringify(recentReferences)); }
    catch { /* Keep recent references in memory when browser storage is unavailable. */ }
  }, [recentReferences, recentStorageKey]);
  const searchTerm = attachmentSearch.trim().toLowerCase();
  const filteredRecent = recentReferences.filter((reference) => referenceIdentity(reference) !== (currentSelection ? referenceIdentity(currentSelection) : '') &&
    (!searchTerm || attachmentLabel(reference).toLowerCase().includes(searchTerm)));
  const recentIds = new Set(filteredRecent.map(referenceIdentity));
  const filteredOptions = referenceOptions.filter(({ reference, label }) => !recentIds.has(referenceIdentity(reference)) &&
    (!currentSelection || referenceIdentity(reference) !== referenceIdentity(currentSelection)) &&
    (!searchTerm || label.toLowerCase().includes(searchTerm)));
  const attachmentSummary = attachments.map((reference) => attachmentLabel(reference) + (reference.note ? ' — ' + reference.note : '')).join('\n');
  useLayoutEffect(() => {
    const element = composer.current;
    if (!element) return;
    element.style.height = 'auto';
    const styles = getComputedStyle(element);
    const maximum = Number.parseFloat(styles.maxHeight);
    const minimum = Number.parseFloat(styles.minHeight);
    const limit = Number.isFinite(maximum) ? Math.max(maximum, Number.isFinite(minimum) ? minimum : 0) : element.scrollHeight;
    const contentHeight = element.scrollHeight;
    element.style.height = `${Math.min(contentHeight, limit)}px`;
    element.style.overflowY = contentHeight > limit ? 'auto' : 'hidden';
  }, [active, prompt]);
  useEffect(() => {
    if (!pointAnnotation) return;
    const reference: ChatReference = { kind: 'point', id: pointAnnotation.sceneId, sceneId: pointAnnotation.sceneId,
      ...(pointAnnotation.variantId ? { variantId: pointAnnotation.variantId } : {}),
      point: { x: pointAnnotation.x, y: pointAnnotation.y }, note: '' };
    updateAttachments((current) => current.some((entry) => entry.kind === 'point' && entry.sceneId === reference.sceneId &&
      entry.point?.x === reference.point?.x && entry.point?.y === reference.point?.y) ? current : [...current, reference]);
    rememberReference(reference);
    onPointAnnotationHandled();
  }, [pointAnnotation, onPointAnnotationHandled]);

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
    const sentAttachments = attachments.map(({ kind, id, sceneId, variantId, point, note }) => ({ kind, id,
      ...(sceneId ? { sceneId } : {}), ...(variantId ? { variantId } : {}), ...(point ? { point } : {}), note }));
    function update(change: (turn: ChatExchange) => ChatExchange) {
      actions.updateTurn(index, change);
    }
    follow.current = true;
    setCanJump(false);
    actions.beginTurn({ text, context: attachmentSummary || undefined, reply: '' });
    setCopyStatus('');
    try {
      const response = await studioPost('chat', {
        gameId: game.id, attachments: sentAttachments, prompt: text, threadId,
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
          if (event.type === 'thread') {
            setAttachmentsByThread((current) => ({ ...current, [event.thread.id]: current['__draft__'] ?? current[attachmentKey] ?? [] }));
            actions.selectThread(event.thread);
          }
          else if (event.type === 'delta') update((turn) => ({ ...turn, reply: turn.reply + event.text }));
          else if (event.type === 'activity') actions.setActivity(event.text);
          else if (event.type === 'error') {
            if (event.code === 'thread-busy') {
              const selectionText = sentAttachments.map((reference) => attachmentLabel(reference) +
                ' (' + reference.id + ')' + (reference.note ? '\nNote: ' + reference.note : '')).join('\n\n');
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
        {attachments.length > 0 && <div className="chat-attachments-summary">
          <Button type="button" variant="ghost" size="xs" aria-expanded={attachmentsExpanded}
            aria-label={attachmentsExpanded ? 'Hide attached references' : 'Show ' + attachments.length + ' attached references'}
            onClick={() => setAttachmentsExpanded((expanded) => !expanded)}>
            <span className="chat-attachment-count">{attachments.length}</span>
            {attachments.length === 1 ? 'reference attached' : 'references attached'}
            <ArrowDown className={attachmentsExpanded ? 'chat-attachments-chevron is-open' : 'chat-attachments-chevron'} aria-hidden="true" />
          </Button>
        </div>}
        {attachmentsExpanded && <div className="chat-attached-list" aria-label="Attached Studio references">
            {attachments.map((reference, index) => <div className="chat-attachment-token" key={referenceIdentity(reference)}>
              <span className="chat-attachment-tag" data-color={referenceColor(reference)} title={attachmentLabel(reference) + (reference.note ? ' — ' + reference.note : '')}>
                <span>{attachmentLabel(reference)}</span>
                <IconButton label={'Remove ' + attachmentLabel(reference)} size="icon-sm" variant="ghost" disabled={running}
                  onClick={() => updateAttachments((current) => current.filter((_, position) => position !== index))}><X aria-hidden="true" /></IconButton>
              </span>
              <input className="chat-attachment-note" aria-label={'Note for ' + attachmentLabel(reference)} placeholder="Add a note…" maxLength={500}
                value={reference.note} disabled={running}
                onChange={(event) => updateAttachments((current) => current.map((entry, position) => position === index
                  ? { ...entry, note: event.target.value } : entry))} />
            </div>)}
        </div>}
        {attachments.length >= 12 && <small className="notice chat-reference-limit">Remove a reference to attach another.</small>}
        {pointMode && <small className="notice chat-point-status" role="status">Click a spot on the scene canvas to add a point reference.</small>}
        <InputGroup aria-label="Codex prompt">
        <InputGroupTextarea ref={composer} aria-label="Message Codex" placeholder="Ask Codex…" maxLength={4000}
          className="chat-prompt-textarea"
          value={prompt} onChange={(event) => actions.setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send();
            }
          }} />
        <InputGroupAddon className="prompt-actions">
          <Popover.Root open={attachmentOpen} onOpenChange={setAttachmentOpen}>
            <Popover.Trigger aria-label="Attach a Studio reference" title="Attach a Studio reference"
              render={<IconButton label="Attach a Studio reference" size="icon-sm" variant="ghost" className="chat-add-reference" disabled={running || attachments.length >= 12}><Plus aria-hidden="true" /></IconButton>} />
            <Popover.Portal>
              <Popover.Positioner align="start" side="top" sideOffset={8} className="appearance-positioner">
                <Popover.Popup className="appearance-popover chat-reference-picker">
                  <Popover.Title>Attach a Studio reference</Popover.Title>
                  <label className="chat-reference-search">
                    <Search size={15} aria-hidden="true" />
                    <input aria-label="Search Studio references" autoFocus value={attachmentSearch} placeholder="Search scenes, hotspots, assets…"
                      onChange={(event) => setAttachmentSearch(event.target.value)} />
                  </label>
                  <ScrollArea className="chat-reference-results" horizontal={false} viewport={{ 'aria-label': 'Studio references' }}>
                  {currentSelection && <section>
                    <h3>Current selection</h3>
                    <ReferenceChoice reference={currentSelection} label={attachmentLabel(currentSelection)}
                      disabled={running || attachments.length >= 12 || attachments.some((entry) => referenceIdentity(entry) === referenceIdentity(currentSelection))}
                      onChoose={addReference} />
                  </section>}
                  {filteredRecent.length > 0 && <section>
                    <h3>Recent</h3>
                    {filteredRecent.map((reference) => <ReferenceChoice key={referenceIdentity(reference)} reference={reference}
                      label={attachmentLabel(reference)} disabled={running || attachments.length >= 12 || attachments.some((entry) => referenceIdentity(entry) === referenceIdentity(reference))}
                      onChoose={addReference} />)}
                  </section>}
                  <section>
                    <h3>{searchTerm ? 'Search results' : 'All Studio references'}</h3>
                    {filteredOptions.length ? filteredOptions.map(({ key, label, reference }) => <ReferenceChoice key={key} reference={reference} label={label}
                      disabled={running || attachments.length >= 12 || attachments.some((entry) => referenceIdentity(entry) === referenceIdentity(reference))}
                      onChoose={addReference} />) : <p className="notice">No matching references.</p>}
                  </section>
                  </ScrollArea>
                  {canMarkPoint && <Button type="button" variant={pointMode ? 'secondary' : 'outline'} size="sm" disabled={running || attachments.length >= 12}
                    onClick={() => { onPointModeChange(!pointMode); setAttachmentOpen(false); }}>
                    {pointMode ? 'Cancel point note' : 'Mark a point on scene'}
                  </Button>}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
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

function ReferenceChoice({ reference, label, disabled, onChoose }: {
  reference: ChatReference;
  label: string;
  disabled: boolean;
  onChoose: (reference: ChatReference) => void;
}) {
  return <Button type="button" variant="ghost" className="chat-reference-option" disabled={disabled}
    onClick={() => onChoose(reference)}>{label}</Button>;
}

function referenceColor(reference: ChatReference) {
  const colors = ['violet', 'blue', 'teal', 'amber', 'rose', 'lime'];
  const value = [reference.kind, reference.sceneId ?? '', reference.id, reference.point?.x ?? '', reference.point?.y ?? ''].join(':');
  let hash = 0;
  for (const character of value) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return colors[hash % colors.length];
}
