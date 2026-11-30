import { useEffect, useRef, useState } from 'react';
import { Button } from './button.tsx';
import type { ChatEvent, ChatSelection, GameInspection } from './contracts.ts';
import { studioPost } from './studio-api.ts';

interface Exchange {
  text: string;
  context?: string | undefined;
  reply: string;
  notice?: string;
}

export function StudioChat({ game, selection, onChange }: {
  game: GameInspection;
  selection: ChatSelection;
  onChange: () => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [withoutSelection, setWithoutSelection] = useState(false);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [running, setRunning] = useState(false);
  const [activity, setActivity] = useState('');
  const request = useRef<AbortController>(null);
  const session = useRef<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const scene = game.scenes?.find(({ id }) => id === selection.sceneId);
  const hotspot = scene?.hotspots.find(({ id }) => id === selection.hotspotId);
  const context = scene ? (hotspot ? `${scene.title} / ${hotspot.label}` : scene.title) : undefined;

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (follow.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [exchanges, activity]);

  async function send() {
    const text = prompt.trim();
    if (!text || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const index = exchanges.length;
    const included = withoutSelection ? undefined : scene;
    const includedHotspot = included ? hotspot : undefined;
    function update(change: (turn: Exchange) => Exchange) {
      setExchanges((current) => current.map((turn, position) => position === index ? change(turn) : turn));
    }
    follow.current = true;
    setExchanges((current) => [...current, { text, context: included ? context : undefined, reply: '' }]);
    setPrompt('');
    setRunning(true);
    setActivity('Connecting to Codex…');
    try {
      const response = await studioPost('chat', {
        gameId: game.id, sceneId: included?.id, hotspotId: includedHotspot?.id, prompt: text, session: session.current,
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
          if (event.type === 'delta') {
            update((turn) => ({ ...turn, reply: turn.reply + event.text }));
          } else if (event.type === 'activity') {
            session.current = response.headers.get('X-Studio-Session');
            setActivity(event.text);
          } else if (event.type === 'error') throw new Error(event.text);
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
        setRunning(false);
        setActivity('');
        onChange();
      }
    }
  }

  return (
    <aside className="chat-panel" aria-label="Codex chat">
      <header className="chat-header">
        <h2>Codex</h2>
        <Button variant="ghost" disabled={running || !exchanges.length} onClick={() => {
          setExchanges([]);
          session.current = null;
        }}>New chat</Button>
      </header>
      <div ref={scroller} className="message-scroller" onScroll={(event) => {
        const element = event.currentTarget;
        follow.current = element.scrollHeight - element.scrollTop - element.clientHeight < 60;
      }}>
        {!exchanges.length && <p className="notice">Ask Codex to work on {game.title}. Select a scene or hotspot to send it with your message.</p>}
        {exchanges.map((turn, index) => <div className="chat-turn" key={index}>
          <div className="user-message">
            {turn.context && <small>{turn.context}</small>}
            <p>{turn.text}</p>
          </div>
          {turn.reply && <p className="assistant-message">{turn.reply}</p>}
          {turn.notice && <p className="notice" role="status">{turn.notice}</p>}
        </div>)}
        {activity && <p className="notice" role="status">{activity}</p>}
      </div>
      <form className="prompt-input" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        {context && <Button variant="ghost" className="context-chip" aria-pressed={!withoutSelection}
          onClick={() => setWithoutSelection((value) => !value)}>
          {withoutSelection ? 'Attach selection' : `Attached · ${context} ×`}
        </Button>}
        <textarea aria-label="Message Codex" placeholder="Ask Codex…" maxLength={4000}
          value={prompt} onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send();
            }
          }} />
        <div className="prompt-actions">
          {running ? <Button variant="outline" onClick={() => request.current?.abort()}>Stop</Button>
            : <Button type="submit" disabled={!prompt.trim()}>Send</Button>}
        </div>
      </form>
    </aside>
  );
}
