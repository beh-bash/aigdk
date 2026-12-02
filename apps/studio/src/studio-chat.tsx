import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useStore } from 'zustand';
import { Popover } from '@base-ui/react/popover';
import { ArrowDown, ArrowUp, BookOpen, Copy, ExternalLink, FileAudio, FileImage, History, Image, LocateFixed, MediaLibrary, Monitor, MousePointer, Plus, RotateCcw, Search, Sparkles, Square, X } from './studio-icons.tsx';
import { assetCategory } from './asset-category.ts';
import { IconButton } from './icon-button.tsx';
import { InputGroup, InputGroupAddon, InputGroupTextarea } from './input-group.tsx';
import { Input } from './form-controls.tsx';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';
import { createChatStore } from './chat-store.ts';
import { Button, buttonVariants } from './button.tsx';
import { DictationButton } from './dictation-button.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { chatScreenshotDataUrl, deleteChatScreenshot, loadChatScreenshot, saveChatScreenshot } from './chat-screenshot-storage.ts';
import { StudioDialog } from './studio-dialog.tsx';
import type { ChatEvent, ChatExchange, ChatHistory, ChatReference, ChatReferenceKind, ChatReferenceOption, ChatSelection, ChatThread, GameInspection, NumberedScenePoint } from './contracts.ts';
import { studioPost } from './studio-api.ts';
import { canCaptureWorkspace, captureWorkspace } from './workspace-screenshot.ts';

const referenceAppearance = {
  scene: { Icon: Image, color: 'blue' },
  variant: { Icon: Copy, color: 'violet' },
  hotspot: { Icon: MousePointer, color: 'amber' },
  point: { Icon: LocateFixed, color: 'teal' },
  content: { Icon: BookOpen, color: 'emerald' },
  asset: { Icon: MediaLibrary, color: 'indigo' },
  screenshot: { Icon: Monitor, color: 'rose' },
} satisfies Record<ChatReferenceKind, { Icon: typeof Image; color: string }>;

const emptyAttachments: ChatReference[] = [];
const assetReferenceIcons = { image: FileImage, audio: FileAudio, icon: Sparkles };

export function StudioChat({ game, studioElement, selection, onChange, active, draft, canMarkPoint, pointMode, pointAnnotation, onPointModeChange, onPointAnnotationHandled, onScenePointsChange }: {
  game: GameInspection;
  studioElement: RefObject<HTMLElement | null>;
  selection: ChatSelection;
  onChange: () => void;
  active: boolean;
  draft?: { text: string } | undefined;
  canMarkPoint: boolean;
  pointMode: boolean;
  pointAnnotation: { sceneId: string; variantId?: string; x: number; y: number } | null;
  onPointModeChange: (active: boolean) => void;
  onPointAnnotationHandled: () => void;
  onScenePointsChange: (points: NumberedScenePoint[]) => void;
}) {
  const [store] = useState(() => createChatStore(game.id));
  const { thread, prompt, exchanges, running, activity,
    historyLoading, historyError, cursor, handoff, actions } = useStore(store);
  const [recentOpen, setRecentOpen] = useState(false);
  const [attachmentOpen, setAttachmentOpen] = useState(false);
  const [attachmentSearch, setAttachmentSearch] = useState('');
  const [screenshotImages, setScreenshotImages] = useState<Record<string, string>>({});
  const [screenshotEditorId, setScreenshotEditorId] = useState<string | null>(null);
  const [screenshotError, setScreenshotError] = useState('');
  const [capturingScreen, setCapturingScreen] = useState(false);
  const captureRequest = useRef<AbortController>(null);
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
      { key: 'scene:' + entry.id, label: 'Scene · ' + entry.title, reference: { kind: 'scene' as const, id: entry.id } },
      ...(entry.variants ?? []).map((variant) => ({ key: 'variant:' + entry.id + ':' + variant.id,
        label: 'Variant · ' + entry.title + ' / ' + variant.label,
        reference: { kind: 'variant' as const, id: variant.id, sceneId: entry.id } })),
      ...entry.hotspots.map((entryHotspot) => ({ key: 'hotspot:' + entry.id + ':' + entryHotspot.id,
        label: 'Hotspot · ' + entry.title + ' / ' + entryHotspot.label,
        reference: { kind: 'hotspot' as const, id: entryHotspot.id, sceneId: entry.id } })),
    ]),
    ...(game.catalog ?? []).map((entry) => ({ key: 'content:' + entry.id,
      label: entry.kind.slice(0, 1).toUpperCase() + entry.kind.slice(1) + ' · ' + entry.title,
      reference: { kind: 'content' as const, id: entry.id } })),
    ...(game.assets ?? []).map((entry) => ({ key: 'asset:' + entry.id,
      label: (entry.kind === 'image' ? 'Image' : 'Audio') + ' · ' + (entry.title ?? entry.id),
      reference: { kind: 'asset' as const, id: entry.id } })),
  ];
  const selectionKey = selection.hotspotId && selection.sceneId ? 'hotspot:' + selection.sceneId + ':' + selection.hotspotId
    : selection.variantId && selection.sceneId ? 'variant:' + selection.sceneId + ':' + selection.variantId
      : selection.sceneId ? 'scene:' + selection.sceneId
        : selection.contentId ? 'content:' + selection.contentId
          : selection.assetId ? 'asset:' + selection.assetId : '';
  const recentStorageKey = 'aigdk-chat-recent-references:' + game.id;
  const [recentReferences, setRecentReferences] = useState<ChatReference[]>(() => {
    try { return readStoredReferences(JSON.parse(localStorage.getItem(recentStorageKey) ?? '[]')); }
    catch { return []; }
  });
  const [attachmentsByThread, setAttachmentsByThread] = useState<Record<string, ChatReference[]>>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem('aigdk-chat-attachments:' + game.id) ?? '{}');
      return saved && typeof saved === 'object' && !Array.isArray(saved)
        ? Object.fromEntries(Object.entries(saved).map(([key, references]) => [key, readStoredReferences(references)]))
        : {};
    }
    catch { return {}; }
  });
  const attachmentKey = thread?.id ?? '__draft__';
  const attachments = attachmentsByThread[attachmentKey] ?? emptyAttachments;
  const scenePoints = useMemo(() => {
    const points = new Map<ChatReference, NumberedScenePoint>();
    for (const reference of attachments) {
      if (reference.kind !== 'point' || !reference.sceneId || !reference.point) continue;
      points.set(reference, { sceneId: reference.sceneId, ...(reference.variantId ? { variantId: reference.variantId } : {}),
        ...reference.point, number: points.size + 1 });
    }
    return points;
  }, [attachments]);
  useLayoutEffect(() => {
    if (active) onScenePointsChange([...scenePoints.values()]);
  }, [active, scenePoints, onScenePointsChange]);
  useEffect(() => {
    if (attachments.length >= 12 && pointMode) onPointModeChange(false);
  }, [attachments.length, pointMode, onPointModeChange]);
  const screenshotIds = attachments.filter((reference) => reference.kind === 'screenshot').map(({ id }) => id);
  const screenshotIdsKey = screenshotIds.join('|');
  const editedScreenshot = attachments.find((reference) => reference.kind === 'screenshot' && reference.id === screenshotEditorId);
  const screenshotsReady = screenshotIds.every((id) => !!screenshotImages[id]);
  useEffect(() => {
    let cancelled = false;
    const missing: string[] = [];
    void Promise.all(screenshotIds.map(async (id) => {
      try {
        const blob = await loadChatScreenshot(id);
        return blob ? [id, await chatScreenshotDataUrl(blob)] as const : (missing.push(id), null);
      } catch { missing.push(id); return null; }
    })).then((entries) => {
      if (cancelled) return;
      const loaded = Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => entry !== null));
      setScreenshotImages(loaded);
      if (missing.length) setScreenshotError('A workspace screenshot is unavailable. Remove it before sending.');
    });
    return () => { cancelled = true; };
  }, [screenshotIdsKey, attachmentKey]);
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
  function attachmentLabel(reference: ChatReference, pointNumber?: number) {
    if (reference.kind === 'screenshot') return 'Screenshot';
    if (reference.kind === 'point' && reference.point) {
      const scene = game.scenes?.find(({ id }) => id === reference.sceneId);
      const title = scene?.title ?? reference.sceneId ?? 'Scene';
      const variant = scene?.variants?.find(({ id }) => id === reference.variantId);
      return `Point${pointNumber ? ' ' + pointNumber : ''} · ${title}${variant ? ' / ' + variant.label : ''} (${Math.round(reference.point.x * 100)}%, ${Math.round(reference.point.y * 100)}%)`;
    }
    return referenceOptions.find(({ reference: option }) => option.kind === reference.kind && option.id === reference.id && option.sceneId === reference.sceneId)?.label
      ?? reference.kind + ' · ' + reference.id;
  }
  function referenceIdentity(reference: ChatReference) {
    return [reference.kind, reference.sceneId ?? '', reference.variantId ?? '', reference.id,
      reference.point?.x ?? '', reference.point?.y ?? ''].join(':');
  }
  function rememberReference(reference: ChatReference) {
    const recentReference = reference;
    setRecentReferences((current) => [recentReference, ...current.filter((entry) => referenceIdentity(entry) !== referenceIdentity(recentReference))].slice(0, 8));
  }
  function addReference(reference: ChatReference) {
    updateAttachments((current) => current.length >= 12 || current.some((entry) => referenceIdentity(entry) === referenceIdentity(reference))
      ? current : [...current, reference]);
    rememberReference(reference);
    setAttachmentOpen(false);
    setAttachmentSearch('');
  }

  function removeReference(reference: ChatReference) {
    updateAttachments((current) => current.filter((entry) => referenceIdentity(entry) !== referenceIdentity(reference)));
    setScreenshotError('');
    if (reference.kind === 'screenshot') {
      const usedElsewhere = Object.entries(attachmentsByThread).some(([key, references]) =>
        key !== attachmentKey && references.some((entry) => entry.kind === 'screenshot' && entry.id === reference.id));
      if (!usedElsewhere) {
        setScreenshotImages((current) => { const next = { ...current }; delete next[reference.id]; return next; });
        void deleteChatScreenshot(reference.id).catch(() => undefined);
      }
      if (screenshotEditorId === reference.id) setScreenshotEditorId(null);
    }
    composer.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (active) return () => captureRequest.current?.abort();
  }, [active]);

  async function captureStudio() {
    const element = studioElement.current;
    if (!element || captureRequest.current || attachments.length >= 12) return;
    const controller = new AbortController();
    captureRequest.current = controller;
    setScreenshotError('');
    setCapturingScreen(true);
    setAttachmentOpen(false);
    onPointModeChange(false);
    try {
      const image = await captureWorkspace(element, controller.signal);
      controller.signal.throwIfAborted();
      const reference: ChatReference = { kind: 'screenshot', id: 'workspace-shot-' + crypto.randomUUID(), markers: [] };
      const imageDataUrl = await chatScreenshotDataUrl(image);
      controller.signal.throwIfAborted();
      await saveChatScreenshot(reference.id, image);
      if (controller.signal.aborted) {
        await deleteChatScreenshot(reference.id);
        return;
      }
      setScreenshotImages((current) => ({ ...current, [reference.id]: imageDataUrl }));
      updateAttachments((current) => [...current, reference]);
    } catch (error) {
      if (controller.signal.aborted || (error instanceof DOMException && error.name === 'NotAllowedError')) return;
      setScreenshotError(error instanceof Error ? error.message : 'Could not capture the workspace.');
    } finally {
      captureRequest.current = null;
      setCapturingScreen(false);
    }
  }
  function addScreenshotMarker(id: string, x: number, y: number) {
    updateAttachments((current) => current.map((reference) => reference.kind === 'screenshot' && reference.id === id
      ? { ...reference, markers: [...(reference.markers ?? []), { x, y }].slice(0, 20) } : reference));
  }
  function removeScreenshotMarker(id: string, markerIndex: number) {
    updateAttachments((current) => current.map((reference) => reference.kind === 'screenshot' && reference.id === id
      ? { ...reference, markers: (reference.markers ?? []).filter((_, index) => index !== markerIndex) } : reference));
  }
  const currentSelection = referenceOptions.find(({ key }) => key === selectionKey)?.reference;
  useEffect(() => { if (currentSelection) rememberReference(currentSelection); }, [selectionKey, game.id]);
  useEffect(() => {
    try { localStorage.setItem(recentStorageKey, JSON.stringify(recentReferences)); }
    catch { /* Keep recent references in memory when browser storage is unavailable. */ }
  }, [recentReferences, recentStorageKey]);
  const searchTerm = attachmentSearch.trim().toLowerCase();
  const filteredRecent = recentReferences.filter((reference) => referenceIdentity(reference) !== (currentSelection ? referenceIdentity(currentSelection) : '') &&
    (reference.kind === 'point' ? game.scenes?.some((scene) => scene.id === reference.sceneId &&
      (!reference.variantId || scene.variants?.some(({ id }) => id === reference.variantId)))
      : referenceOptions.some((option) => referenceIdentity(option.reference) === referenceIdentity(reference))) &&
    (!searchTerm || attachmentLabel(reference).toLowerCase().includes(searchTerm)));
  const recentIds = new Set(filteredRecent.map(referenceIdentity));
  const filteredOptions = referenceOptions.filter(({ reference, label }) => !recentIds.has(referenceIdentity(reference)) &&
    (!currentSelection || referenceIdentity(reference) !== referenceIdentity(currentSelection)) &&
    (!searchTerm || label.toLowerCase().includes(searchTerm)));
  const attachmentSummary = attachments.map((reference, index) => reference.kind === 'screenshot'
    ? 'Screenshot ' + (attachments.slice(0, index + 1).filter((entry) => entry.kind === 'screenshot').length)
    : attachmentLabel(reference, scenePoints.get(reference)?.number)).join('\n');
  useLayoutEffect(() => {
    const element = composer.current;
    if (!element) return;
    if (CSS.supports('field-sizing', 'content')) {
      element.style.removeProperty('height');
      element.style.removeProperty('overflow-y');
      return;
    }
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
      point: { x: pointAnnotation.x, y: pointAnnotation.y } };
    addReference(reference);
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
    let request: AbortController | undefined;
    function refreshRecent() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      setRecentError('');
      void studioPost('chat-history', { gameId: game.id }, controller.signal)
        .then((response) => response.json() as Promise<{ threads: ChatThread[] }>)
        .then(({ threads }) => { if (!controller.signal.aborted) setRecent(threads); })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setRecentError(error instanceof Error ? error.message : 'Could not load recent chats.');
        });
    }
    refreshRecent();
    window.addEventListener('focus', refreshRecent);
    return () => {
      window.removeEventListener('focus', refreshRecent);
      request?.abort();
    };
  }, [recentOpen, game.id]);

  function switchChat(next: ChatThread | null) {
    if (captureRequest.current) return;
    setRecentOpen(false);
    if (next?.id === threadId) return;
    const pendingHistory = historyRequest.current;
    historyRequest.current = null;
    pendingHistory?.abort();
    follow.current = true;
    setCanJump(false);
    setCopyStatus('');
    setScreenshotEditorId(null);
    setScreenshotError('');
    onPointModeChange(false);
    actions.switchThread(next);
  }

  async function send() {
    const text = prompt.trim();
    if (!text || request.current || captureRequest.current || historyRequest.current || historyLoading || dictating || !screenshotsReady) return;
    onPointModeChange(false);
    const controller = new AbortController();
    request.current = controller;
    const index = exchanges.length;
    const sentAttachments = attachments.map(({ kind, id, sceneId, variantId, point, markers }) => ({ kind, id,
      ...(sceneId ? { sceneId } : {}), ...(variantId ? { variantId } : {}), ...(point ? { point } : {}),
      ...(markers ? { markers } : {}) }));
    function update(change: (turn: ChatExchange) => ChatExchange) {
      actions.updateTurn(index, change);
    }
    follow.current = true;
    setCanJump(false);
    actions.beginTurn({ text, context: attachmentSummary || undefined, reply: '' });
    setCopyStatus('');
    try {
      const response = await studioPost('chat', {
        gameId: game.id, attachments: sentAttachments.map((reference) => reference.kind === 'screenshot'
          ? { ...reference, imageDataUrl: screenshotImages[reference.id] } : reference), prompt: text, threadId,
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
            if (!threadId) setAttachmentsByThread(({ __draft__: pending, ...saved }) => ({
              ...saved, [event.thread.id]: pending ?? [],
            }));
            actions.selectThread(event.thread);
          }
          else if (event.type === 'delta') update((turn) => ({ ...turn, reply: turn.reply + event.text }));
          else if (event.type === 'activity') actions.setActivity(event.text);
          else if (event.type === 'error') {
            if (event.code === 'thread-busy') {
              const selectionText = attachments.map((reference) => {
                if (reference.kind === 'screenshot') return 'Workspace screenshot: attach the image again in Desktop.';
                return attachmentLabel(reference, scenePoints.get(reference)?.number) + ' (' + [reference.sceneId, reference.variantId, reference.id].filter(Boolean).join(' / ') + ')';
              }).join('\n\n');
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
          <Popover.Root open={recentOpen} onOpenChange={(open) => {
            if (open) {
              setRecent(undefined);
              setRecentError('');
            }
            setRecentOpen(open);
          }}>
            <Popover.Trigger aria-label="Recent chats" title="Recent chats"
              render={<Button variant="ghost" size="icon" />} disabled={running || dictating || capturingScreen}>
              <History aria-hidden="true" />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner align="end" sideOffset={8} className="appearance-positioner">
                <Popover.Popup className="appearance-popover chat-popover chat-history">
                  <Popover.Title>Workspace chats</Popover.Title>
                  {recentError ? <ErrorAlert>{recentError}</ErrorAlert> : !recent ? <p role="status" className="inline-flex items-center gap-2"><Spinner />Loading chats…</p> :
                    !recent.length ? <p className="notice">No saved chats in this workspace.</p> :
                    <ScrollArea className="min-h-0 min-w-0" horizontal={false} viewport={{ 'aria-label': 'Saved chats', className: 'h-auto' }}><ul>{recent.map((entry) => <li key={entry.id}>
                      <Button variant="ghost" aria-current={threadId === entry.id ? 'true' : undefined} title={entry.title}
                        onClick={() => switchChat(entry)}><span className="min-w-0 flex-1 truncate">{entry.title}</span></Button>
                    </li>)}</ul></ScrollArea>}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <IconButton label="New chat" side="bottom" disabled={running || dictating || capturingScreen || !thread}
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
        {attachments.length >= 12 && <small className="notice chat-reference-limit">Remove a reference to attach another.</small>}
        {screenshotError && <small className="notice chat-reference-limit" role="alert">{screenshotError}</small>}
        <InputGroup aria-label="Codex prompt">
        {!!attachments.length && <InputGroupAddon align="block-start" className="chat-attachments">
          <ScrollArea className="w-full min-w-0" horizontal={false}
            viewport={{ className: 'h-auto max-h-[min(7rem,20dvh)] pr-2' }}>
            <ul className="chat-attachment-list" aria-label="Attached Studio references">
              {attachments.map((reference) => {
                const appearance = referenceAppearance[reference.kind];
                const asset = reference.kind === 'asset' ? game.assets?.find(({ id }) => id === reference.id) : undefined;
                const Icon = asset ? assetReferenceIcons[assetCategory(asset)] : appearance.Icon;
                const title = attachmentLabel(reference, scenePoints.get(reference)?.number);
                const markerCount = reference.kind === 'screenshot' ? reference.markers?.length ?? 0 : 0;
                const label = markerCount ? `${title} · ${markerCount} point${markerCount === 1 ? '' : 's'}` : title;
                return <li className="chat-attachment" data-accent-swatch={appearance.color} key={referenceIdentity(reference)}>
                  {reference.kind === 'screenshot'
                    ? <Button type="button" variant="link" className="chat-attachment-open" disabled={running || !screenshotImages[reference.id]}
                      aria-label={label + '. Open screenshot to edit point markers'} title="Open screenshot to edit point markers"
                      onClick={() => setScreenshotEditorId(reference.id)}>
                      <Icon aria-hidden="true" /><span>{label}</span>
                    </Button>
                    : <span className="chat-attachment-label"><Icon aria-hidden="true" /><span>{label}</span></span>}
                  <IconButton label={'Remove ' + label} size="icon-xs" variant="ghost" disabled={running}
                    className="chat-attachment-remove" onClick={() => removeReference(reference)}><X aria-hidden="true" /></IconButton>
                </li>;
              })}
            </ul>
          </ScrollArea>
        </InputGroupAddon>}
        <InputGroupTextarea ref={composer} aria-label="Message Codex" placeholder="Ask Codex…" maxLength={4000}
          className="chat-prompt-textarea"
          value={prompt} onChange={(event) => {
            const element = event.currentTarget;
            if (!CSS.supports('field-sizing', 'content')) {
              element.style.height = 'auto';
              const styles = getComputedStyle(element);
              const maximum = Number.parseFloat(styles.maxHeight);
              const minimum = Number.parseFloat(styles.minHeight);
              const limit = Number.isFinite(maximum) ? Math.max(maximum, Number.isFinite(minimum) ? minimum : 0) : element.scrollHeight;
              const contentHeight = element.scrollHeight;
              element.style.height = `${Math.min(contentHeight, limit)}px`;
              element.style.overflowY = contentHeight > limit ? 'auto' : 'hidden';
            }
            actions.setPrompt(element.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send();
            }
          }} />
        <InputGroupAddon className="prompt-actions">
          <div className="prompt-attachment-actions" role="group" aria-label="Attachment actions">
          <Popover.Root open={attachmentOpen} onOpenChange={setAttachmentOpen}>
            <Popover.Trigger aria-label="Attach a Studio reference" title="Attach a Studio reference"
              render={<IconButton label="Attach a Studio reference" size="icon-sm" disabled={running || capturingScreen || attachments.length >= 12}><Plus aria-hidden="true" /></IconButton>} />
            <Popover.Portal>
              <Popover.Positioner align="start" side="top" sideOffset={8} className="appearance-positioner">
                <Popover.Popup className="appearance-popover chat-popover chat-reference-picker">
                  <Popover.Title>Attach a Studio reference</Popover.Title>
                  <label className="chat-reference-search">
                    <Search size={15} aria-hidden="true" />
                    <Input aria-label="Search Studio references" autoFocus value={attachmentSearch} placeholder="Search scenes, hotspots, assets…"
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
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          {canCaptureWorkspace() && <IconButton label={capturingScreen ? 'Capturing Studio' : 'Capture Studio'} size="icon-sm"
            disabled={running || capturingScreen || attachments.length >= 12} onClick={() => void captureStudio()}>
            <Monitor aria-hidden="true" />
          </IconButton>}
          <IconButton id="studio-mark-points" label="Mark points on scene" size="icon-sm"
            variant={pointMode ? 'secondary' : 'ghost'} aria-pressed={pointMode}
            disabled={!canMarkPoint || running || capturingScreen || attachments.length >= 12}
            onClick={() => { onPointModeChange(!pointMode); setAttachmentOpen(false); }}>
            <LocateFixed aria-hidden="true" />
          </IconButton>
          </div>
          <span className="prompt-action-spacer" aria-hidden="true" />
          <DictationButton active={active} disabled={running || historyLoading} onListening={setDictating}
            onText={(text) => actions.setPrompt((value) => (value.trimEnd() + (value.trim() ? ' ' : '') + text).slice(0, 4000))} />
          {running ? <IconButton variant="outline" size="icon-sm" label="Stop"
            onClick={() => request.current?.abort()}><Square aria-hidden="true" /></IconButton>
            : <IconButton type="submit" variant="default" size="icon-sm" label="Send"
              disabled={!prompt.trim() || historyLoading || dictating || capturingScreen || !screenshotsReady}><ArrowUp aria-hidden="true" /></IconButton>}
        </InputGroupAddon>
        </InputGroup>
      </form>
      <StudioDialog open={!!editedScreenshot} onOpenChange={(open) => { if (!open) setScreenshotEditorId(null); }}
        title="Mark screenshot" description="Click the image to add a point. Click a point marker to remove it."
        className="chat-screenshot-dialog" footer={<Button onClick={() => setScreenshotEditorId(null)}>Done</Button>}>
        {editedScreenshot && screenshotImages[editedScreenshot.id] ? <div className="chat-screenshot-stage">
          <img src={screenshotImages[editedScreenshot.id]} alt="Captured Studio workspace for Codex" onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const markers = editedScreenshot.markers ?? [];
            if (markers.length >= 20) { setScreenshotError('A screenshot can have up to 20 point markers.'); return; }
            setScreenshotError('');
            addScreenshotMarker(editedScreenshot.id,
              Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
              Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)));
          }} />
          {(editedScreenshot.markers ?? []).map((marker, index) => <button type="button" className="chat-screenshot-marker"
            key={`${marker.x}:${marker.y}:${index}`} style={{ left: `${marker.x * 100}%`, top: `${marker.y * 100}%` }}
            aria-label={`Remove point ${index + 1}`} title={`Remove point ${index + 1}`} onClick={(event) => {
              event.stopPropagation();
              removeScreenshotMarker(editedScreenshot.id, index);
              setScreenshotError('');
            }}><LocateFixed aria-hidden="true" /><span>{index + 1}</span></button>)}
          {screenshotError && <p className="sr-only" role="status">{screenshotError}</p>}
        </div> : <div className="chat-screenshot-loading" role="status"><Spinner />Loading screenshot…</div>}
      </StudioDialog>
    </aside>
  );
}

function readStoredReferences(value: unknown): ChatReference[] {
  if (!Array.isArray(value)) return [];
  const point = (item: unknown) => !!item && typeof item === 'object' &&
    'x' in item && typeof item.x === 'number' && item.x >= 0 && item.x <= 1 &&
    'y' in item && typeof item.y === 'number' && item.y >= 0 && item.y <= 1;
  return value.filter((item): item is ChatReference => item && typeof item === 'object' &&
    typeof item.id === 'string' && ['scene', 'variant', 'hotspot', 'point', 'content', 'asset', 'screenshot'].includes(item.kind) &&
    (item.kind !== 'point' || point(item.point)) &&
    (item.kind !== 'screenshot' || (item.id.startsWith('workspace-shot-') &&
      Array.isArray(item.markers) && item.markers.length <= 20 && item.markers.every(point)))).slice(0, 12);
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
