import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Hand, Maximize, Minus, MousePointer2, Plus, Scan } from 'lucide-react';
import type { SceneManifest } from '@aigdk/schemas';
import { Button } from './button.tsx';
import { CanvasMenu } from './canvas-menu.tsx';
import { ScrollArea } from './scroll-area.tsx';
import type { GameInspection, Hotspot } from './contracts.ts';
import { studioPost } from './studio-api.ts';

type Bounds = Hotspot['bounds'];
type Point = { x: number; y: number };
const fields = ['x', 'y', 'width', 'height'] as const;

function point(canvas: HTMLElement, event: { clientX: number; clientY: number }): Point {
  const rect = canvas.getBoundingClientRect();
  const normalize = (value: number) => Math.max(0, Math.min(1, value));
  return { x: normalize((event.clientX - rect.left) / rect.width), y: normalize((event.clientY - rect.top) / rect.height) };
}

function polygon(points: Point[]): Bounds {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function rectangle(start: Point, end: Point): Bounds {
  const round = (value: number) => Number(value.toFixed(5));
  const x = round(Math.min(start.x, end.x));
  const y = round(Math.min(start.y, end.y));
  return { x, y, width: round(round(Math.max(start.x, end.x)) - x), height: round(round(Math.max(start.y, end.y)) - y) };
}

const zoomLevels = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export function HotspotEditor({ game, scene, selected, choose, onSave, inspectorTarget, showInspector, prepareDrawing }: {
  game: GameInspection;
  scene: SceneManifest[number];
  selected: string | undefined;
  choose: (id?: string) => void;
  onSave: (scenes: SceneManifest) => void;
  inspectorTarget: HTMLDivElement | null;
  showInspector: () => void;
  prepareDrawing: () => void;
}) {
  const [draft, setDraft] = useState<{ previous: Hotspot | null; next: Hotspot }>();
  const [draw, setDraw] = useState<'rectangle' | 'polygon'>();
  const [vertices, setVertices] = useState<Point[]>([]);
  const [mode, setMode] = useState<'select' | 'pan'>('select');
  const [outline, setOutline] = useState<Bounds>();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [imageLoaded, setImageLoaded] = useState(false);
  const [aspect, setAspect] = useState(16 / 9);
  const [zoom, setZoom] = useState(2);
  const start = useRef<{ point: Point; pointer: number } | null>(null);
  const vertexDrag = useRef<number | null>(null);
  const pan = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const shell = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const current = scene.hotspots.find(({ id }) => id === selected);
  const image = scene.references.map(({ assetId }) => game.assets?.find(({ id }) => id === assetId))
    .find((asset) => asset?.kind === 'image' && asset.runtime);
  const bounds = outline ?? draft?.next.bounds;

  function startDrawing(shape: 'rectangle' | 'polygon') {
    setDraw(shape);
    setVertices([]);
    setMode('select');
    setOutline(undefined);
    prepareDrawing();
  }

  function begin(previous: Hotspot | null, shape?: 'rectangle' | 'polygon') {
    setDraft({ previous, next: previous ?? { id: '', label: '', bounds: { x: 0, y: 0, width: 0, height: 0 } } });
    setNotice(undefined);
    setDraw(undefined);
    setOutline(undefined);
    if (shape) startDrawing(shape);
    else showInspector();
  }

  function shape(event: PointerEvent<HTMLDivElement>, done: boolean) {
    if (start.current?.pointer !== event.pointerId) return;
    const next = rectangle(start.current.point, point(event.currentTarget, event));
    if (done) {
      start.current = null;
      setOutline(undefined);
      if (next.width > 0 && next.height > 0) {
        setDraft((current) => {
          if (!current) return current;
          const { points: _, ...hotspot } = current.next;
          return { ...current, next: { ...hotspot, bounds: next } };
        });
        setDraw(undefined);
        showInspector();
      }
    } else setOutline(next);
  }

  function finishPolygon() {
    if (vertices.length < 3) return;
    setDraft((current) => current && { ...current, next: { ...current.next, points: vertices, bounds: polygon(vertices) } });
    setVertices([]);
    setDraw(undefined);
    showInspector();
  }

  async function save() {
    if (!draft || pending) return;
    setPending(true);
    setNotice(undefined);
    try {
      const response = await studioPost('hotspot', {
        gameId: game.id, sceneId: scene.id, hotspot: draft.next, previous: draft.previous,
      });
      const saved = await response.json() as { scenes: SceneManifest };
      onSave(saved.scenes);
      choose(draft.next.id);
      setDraft(undefined);
      setDraw(undefined);
      setNotice({ text: 'Hotspot saved.' });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Could not save the hotspot.', error: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="hotspot-editor" aria-label="Hotspot editor">
      {image ? <div ref={shell} className="scene-stage-shell" data-pan={mode === 'pan'}>
          <h2 className="floating-scene-name">{scene.title}</h2>
          <div className="canvas-mode" aria-label="Canvas tools">
            <Button variant="ghost" size="icon" aria-label="Select" title="Select" aria-pressed={mode === 'select'}
              disabled={!!draw} onClick={() => setMode('select')}><MousePointer2 /></Button>
            <Button variant="ghost" size="icon" aria-label="Pan" title="Pan" aria-pressed={mode === 'pan'}
              disabled={!!draw} onClick={() => setMode('pan')}><Hand /></Button>
          </div>
          <div className="zoom-tools" role="group" aria-label="Canvas zoom">
            <Button variant="ghost" size="icon" aria-label="Zoom out" disabled={!imageLoaded || zoom === 0}
              onClick={() => setZoom(zoom - 1)}><Minus /></Button>
            <span aria-live="polite">{Math.round((zoomLevels[zoom] ?? 1) * 100)}%</span>
            <Button variant="ghost" size="icon" aria-label="Zoom in" disabled={!imageLoaded || zoom === zoomLevels.length - 1}
              onClick={() => setZoom(zoom + 1)}><Plus /></Button>
            <Button variant="ghost" size="icon" aria-label="Fit canvas" disabled={!imageLoaded}
              onClick={() => setZoom(2)}><Scan /></Button>
            <Button variant="ghost" size="icon" aria-label="Toggle canvas fullscreen"
              onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void shell.current?.requestFullscreen().catch(() => undefined); }}><Maximize /></Button>
          </div>
          {draw && <div className="drawing-status" role="status">
            {draw === 'polygon' ? 'Click to add vertices.' : 'Drag to draw a rectangle.'}
            {draw === 'polygon' && <Button disabled={vertices.length < 3} onClick={finishPolygon}>Finish polygon</Button>}
            <Button variant="outline" onClick={() => { setDraw(undefined); setVertices([]); showInspector(); }}>Stop drawing</Button>
          </div>}
        <CanvasMenu actions={[
          { label: 'New rectangle hotspot', run: () => begin(null, 'rectangle'), disabled: !imageLoaded || !!draft },
          { label: 'New polygon hotspot', run: () => begin(null, 'polygon'), disabled: !imageLoaded || !!draft },
          { label: 'Fit canvas', run: () => setZoom(2) },
        ]}>
        <ScrollArea className="scene-viewport" viewport={{
          'aria-label': 'Scene canvas',
          onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
            if (mode !== 'pan' || event.button !== 0) return;
            const view = event.currentTarget;
            pan.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop };
            view.setPointerCapture(event.pointerId);
          },
          onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
            const start = pan.current;
            if (start?.id !== event.pointerId) return;
            event.currentTarget.scrollLeft = start.left + start.x - event.clientX;
            event.currentTarget.scrollTop = start.top + start.y - event.clientY;
          },
          onLostPointerCapture: () => { pan.current = null; },
        }}>
        <div className="canvas-stage"><div ref={canvas} className="scene-canvas" data-drawing={!!draw}
        style={{ '--image-aspect': aspect, '--canvas-zoom': zoomLevels[zoom] ?? 1 } as CSSProperties}
        onPointerDown={(event) => {
          if (draw !== 'rectangle' || !imageLoaded || !event.isPrimary || event.button !== 0) return;
          start.current = { point: point(event.currentTarget, event), pointer: event.pointerId };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onClick={(event) => {
          if (draw === 'polygon' && vertices.length < 24) setVertices([...vertices, point(event.currentTarget, event)]);
        }}
        onPointerMove={(event) => shape(event, false)} onPointerUp={(event) => shape(event, true)}
        onPointerCancel={() => { start.current = null; setOutline(undefined); }}>
        <img src={`/api/studio/media/${game.id}/${image.id}`} alt={`Scene artwork for ${scene.title}`}
          draggable={false} onLoad={(event) => {
            setAspect(event.currentTarget.naturalWidth / event.currentTarget.naturalHeight);
            setImageLoaded(true);
          }} onError={() => setImageLoaded(false)} />
        {imageLoaded && scene.hotspots.map((hotspot) => {
          const propAssetId = scene.props.find(({ id }) => id === hotspot.propId)?.assetId;
          const propAsset = game.assets?.find(({ id, kind, runtime }) => id === propAssetId && kind === 'image' && runtime);
          return <button key={hotspot.id} type="button"
            className="canvas-hotspot" aria-label={hotspot.label} aria-pressed={selected === hotspot.id}
            disabled={!!draft || mode === 'pan'} style={placement(hotspot.bounds, hotspot.points)} onClick={() => choose(hotspot.id)}>
            {propAsset && <img className="studio-prop" src={`/api/studio/media/${game.id}/${propAsset.id}`} alt="" draggable={false} />}
          </button>;
        })}
        {imageLoaded && bounds && <div className="canvas-hotspot draft-outline" style={placement(bounds, outline ? undefined : draft?.next.points)} />}
        {vertices.length > 0 && <svg className="polygon-guide" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={vertices.map(({ x, y }) => `${x * 100},${y * 100}`).join(' ')} />
        </svg>}
        {vertices.map(({ x, y }, i) => <span key={i} className="polygon-vertex" style={{left: `${x * 100}%`, top: `${y * 100}%`}} />)}
        {!draw && draft?.next.points?.map(({ x, y }, i) => <button type="button" key={i} className="polygon-vertex"
          style={{left: `${x * 100}%`, top: `${y * 100}%`}} aria-label={`Vertex ${i + 1}`}
          onPointerDown={(event) => {
            if (mode === 'pan') return;
            vertexDrag.current = i;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (vertexDrag.current !== i || !canvas.current) return;
            const next = point(canvas.current, event);
            setDraft((current) => {
              const points = current?.next.points?.map((vertex, index) => index === i ? next : vertex);
              return current && points ? { ...current, next: { ...current.next, points, bounds: polygon(points) } } : current;
            });
          }} onLostPointerCapture={() => { vertexDrag.current = null; }} />)}
      </div></div></ScrollArea></CanvasMenu></div> : <p className="notice">Add an image reference with a runtime file to draw on this scene.</p>}
      {inspectorTarget && createPortal(<>
      {notice && <p className={notice.error ? 'problem' : 'notice'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      {!draft && <div className="hotspot-list">
        <Button variant="outline" disabled={!imageLoaded || pending} onClick={() => begin(null, 'rectangle')}>New hotspot</Button>
        <Button variant="outline" disabled={!imageLoaded || pending} onClick={() => begin(null, 'polygon')}>New polygon</Button>
      </div>}
      {current && !draft && <section className="hotspot-inspection">
        <h2>Selected hotspot</h2><p>{current.label}</p>
        <Button variant="outline" onClick={() => begin(current)}>Edit hotspot</Button>
      </section>}
      {draft && <form className="hotspot-form" aria-label="Hotspot settings" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <h2>Hotspot settings</h2>
        <label>Label<input required maxLength={120} value={draft.next.label}
          onChange={(event) => setDraft({ ...draft, next: { ...draft.next, label: event.target.value } })} /></label>
        <label>Hotspot ID<input required pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" maxLength={64} readOnly={!!draft.previous}
          value={draft.next.id} onChange={(event) => setDraft({ ...draft, next: { ...draft.next, id: event.target.value } })} /></label>
        <label>Prop<select value={draft.next.propId ?? ''} onChange={(event) => {
          const { propId: _, ...next } = draft.next;
          setDraft({ ...draft, next: event.target.value ? { ...next, propId: event.target.value } : next });
        }}>
          <option value="">None</option>
          {scene.props.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <div className="bounds-fields">
          {fields.map((field) => <label key={field}>{field.toUpperCase()}
            <input aria-label={field} type="number" readOnly={!!draft.next.points} required min={field === 'width' || field === 'height' ? 0.00001 : 0}
              max={1} step="any" value={draft.next.bounds[field]} onChange={(event) => {
                setDraft({ ...draft, next: { ...draft.next, bounds: {
                  ...draft.next.bounds, [field]: event.currentTarget.valueAsNumber || 0,
                } } });
                setDraw(undefined);
              }} />
          </label>)}
        </div>
        <div className="hotspot-list">
          <Button type="submit" disabled={pending || !!draw}>{pending ? 'Saving…' : 'Save hotspot'}</Button>
          <Button variant="outline" disabled={!imageLoaded || pending} onClick={() => startDrawing('rectangle')}>Draw rectangle</Button>
          <Button variant="outline" disabled={!imageLoaded || pending} onClick={() => startDrawing('polygon')}>Draw polygon</Button>
          <Button variant="ghost" disabled={pending} onClick={() => { setDraft(undefined); setDraw(undefined); setOutline(undefined); setVertices([]); }}>Cancel</Button>
        </div>
      </form>}
      </>, inspectorTarget)}
    </section>
  );
}

function placement({ x, y, width, height }: Bounds, points?: Point[]) {
  return { left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%`, height: `${height * 100}%`,
    ...(points && width > 0 && height > 0 ? {
      clipPath: `polygon(${points.map((point) => `${(point.x - x) * 100 / width}% ${(point.y - y) * 100 / height}%`).join(',')})`,
    } : {}),
  };
}
