import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { SceneManifest } from '@aigdk/schemas';
import { interactionRecord } from '@aigdk/schemas';
import { Button } from './button.tsx';
import { Input, Textarea } from './form-controls.tsx';
import { SelectField } from './select.tsx';
import { MousePointer, Pencil, Save, Scan } from './studio-icons.tsx';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';
import { CanvasViewport, useCanvasZoom } from './canvas-viewport.tsx';
import type { GameInspection, Hotspot, NumberedScenePoint } from './contracts.ts';
import { studioPost } from './studio-api.ts';
import { ViewportControls } from './viewport-controls.tsx';

type Bounds = NonNullable<Hotspot['bounds']>;
const emptyBounds: Bounds = { x: 0, y: 0, width: 0, height: 0 };
type Point = { x: number; y: number };
type Scene = SceneManifest[number];
type SceneVariant = NonNullable<Scene['variants']>[number];

export function sceneArtwork(game: GameInspection, scene: Scene, variant?: SceneVariant) {
  const backgroundId = variant?.assetId ?? scene.backgroundAssetId;
  return (backgroundId ? [{ assetId: backgroundId }] : scene.references).map(({ assetId }) => game.assets?.find(({ id }) => id === assetId))
    .find((asset) => asset?.kind === 'image' && (asset.runtime || asset.delivery));
}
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

export function HotspotEditor({ game, scene, variant, selected, choose, onSave, inspectorTarget, openInspector, revealInspector, prepareDrawing, pointMode, scenePoints, onPoint, onPointModeDone }: {
  game: GameInspection;
  scene: Scene;
  variant: SceneVariant | undefined;
  selected: string | undefined;
  choose: (id?: string) => void;
  onSave: (scenes: SceneManifest) => void;
  inspectorTarget: HTMLDivElement | null;
  openInspector: () => void;
  revealInspector: () => void;
  prepareDrawing: () => void;
  pointMode: boolean;
  scenePoints: NumberedScenePoint[];
  onPoint: (point: Point) => void;
  onPointModeDone: () => void;
}) {
  const [draft, setDraft] = useState<{ previous: Hotspot | null; next: Hotspot }>();
  const [draw, setDraw] = useState<'rectangle' | 'polygon'>();
  const [vertices, setVertices] = useState<Point[]>([]);
  const [outline, setOutline] = useState<Bounds>();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [loadedImage, setLoadedImage] = useState<{ id: string; aspect: number }>();
  const [failedImage, setFailedImage] = useState<string>();
  const start = useRef<{ point: Point; pointer: number } | null>(null);
  const vertexDrag = useRef<number | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const finishPoints = useRef<HTMLButtonElement>(null);
  const current = scene.hotspots.find(({ id }) => id === selected);
  const image = sceneArtwork(game, scene, variant);
  const imageLoaded = !!image && loadedImage?.id === image.id;
  const nativeWidth = 1080 * (imageLoaded ? loadedImage.aspect : 16 / 9);
  const { shell, zoom, ready, ...zoomActions } = useCanvasZoom(nativeWidth, 1080, !!image);
  const bounds = outline ?? draft?.next.bounds;

  useLayoutEffect(() => {
    if (pointMode) finishPoints.current?.focus({ preventScroll: true });
  }, [pointMode]);

  function startDrawing(shape: 'rectangle' | 'polygon') {
    setDraw(shape);
    setVertices([]);
    setOutline(undefined);
    prepareDrawing();
  }

  function begin(previous: Hotspot | null, shape?: 'rectangle' | 'polygon') {
    setDraft({ previous, next: previous ?? { id: '', label: '', bounds: emptyBounds } });
    setNotice(undefined);
    setDraw(undefined);
    setOutline(undefined);
    if (shape) startDrawing(shape);
    else revealInspector();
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
        revealInspector();
      }
    } else setOutline(next);
  }

  function finishPolygon() {
    if (vertices.length < 3) return;
    setDraft((current) => current && { ...current, next: { ...current.next, points: vertices, bounds: polygon(vertices) } });
    setVertices([]);
    setDraw(undefined);
    revealInspector();
  }

  async function save(form: HTMLFormElement) {
    if (!draft || pending) return;
    setPending(true);
    setNotice(undefined);
    try {
      const value = String(new FormData(form).get('interaction') ?? '').trim();
      const interaction = value ? interactionRecord.parse(JSON.parse(value)) : undefined;
      const response = await studioPost('hotspot', {
        gameId: game.id, sceneId: scene.id, hotspot: { ...draft.next, interaction }, previous: draft.previous,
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
      {image ? <div ref={shell} className="scene-stage-shell" data-drawing={!!draw} data-marking-points={pointMode || undefined}>
          <h2 className="floating-scene-name">{scene.title}{variant && ` · ${variant.label}`}</h2>
          <ViewportControls label="Canvas" target={shell} zoom={zoom}
            canZoomOut={imageLoaded && zoom > .05} canZoomIn={imageLoaded && zoom < 4} canFit={imageLoaded}
            {...zoomActions} />
          {pointMode ? <div className="drawing-status">
            <span role="status">Click the scene to mark points.</span>
            <Button ref={finishPoints} aria-label="Done marking points" size="sm" variant="outline" onClick={onPointModeDone}>Done</Button>
          </div> : draw && <div className="drawing-status" role="status">
            {draw === 'polygon' ? 'Click to add vertices.' : 'Drag to draw a rectangle.'}
            {draw === 'polygon' && <Button disabled={vertices.length < 3} onClick={finishPolygon}>Finish polygon</Button>}
            <Button variant="outline" onClick={() => { setDraw(undefined); setVertices([]); revealInspector(); }}>Stop drawing</Button>
          </div>}
        <CanvasViewport label="Scene canvas" drawing={!!draw}
          {...(!pointMode && !draft && { onBackgroundClick: () => choose() })}>
        {failedImage === image.id && <p className="notice" role="status">Scene artwork could not be loaded.</p>}
        <div ref={canvas} className="scene-canvas" data-drawing={!!draw} data-point-mode={pointMode}
        style={{ width: Math.max(1, nativeWidth * zoom), visibility: ready && imageLoaded ? undefined : 'hidden' }}
        onPointerDown={(event) => {
          if (pointMode || draw !== 'rectangle' || !imageLoaded || !event.isPrimary || event.button !== 0) return;
          start.current = { point: point(event.currentTarget, event), pointer: event.pointerId };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onClick={(event) => {
          if (pointMode) { onPoint(point(event.currentTarget, event)); return; }
          if (draw === 'polygon' && vertices.length < 24) setVertices([...vertices, point(event.currentTarget, event)]);
        }}
        onPointerMove={(event) => shape(event, false)} onPointerUp={(event) => shape(event, true)}
        onPointerCancel={() => { start.current = null; setOutline(undefined); }}>
        <img key={image.id} src={`/api/studio/media/${game.id}/${image.id}`} alt={`Scene artwork for ${scene.title}`}
          draggable={false} onLoad={(event) => {
            setFailedImage(undefined);
            setLoadedImage({ id: image.id, aspect: event.currentTarget.naturalWidth / event.currentTarget.naturalHeight });
          }} onError={() => { setLoadedImage(undefined); setFailedImage(image.id); }} />
        {imageLoaded && scene.hotspots.map((hotspot) => {
          if (!hotspot.bounds) return null;
          const prop = scene.props.find(({ id }) => id === hotspot.propId);
          const propAsset = game.assets?.find(({ id, kind, runtime, delivery }) => id === prop?.assetId && kind === 'image' && (runtime || delivery));
          return <button key={hotspot.id} type="button"
            className="canvas-hotspot" aria-label={prop ? prop.label : hotspot.label} title={hotspot.label} aria-pressed={selected === hotspot.id}
            disabled={!!draft} style={placement(hotspot.bounds, hotspot.points)} onClick={(event) => {
              if (pointMode && canvas.current) {
                event.stopPropagation();
                if (event.detail > 0) onPoint(point(canvas.current, event));
                return;
              }
              choose(hotspot.id);
            }}>
            {propAsset && <img className="studio-prop" src={`/api/studio/media/${game.id}/${propAsset.id}`} alt="" draggable={false} />}
          </button>;
        })}
        {imageLoaded && scenePoints.map(({ x, y, number }) => <span key={number} className="chat-scene-point"
          style={{ left: `${x * 100}%`, top: `${y * 100}%` }} aria-hidden="true">{number}</span>)}
        {imageLoaded && bounds && <div className="canvas-hotspot draft-outline" style={placement(bounds, outline ? undefined : draft?.next.points)} />}
        {vertices.length > 0 && <svg className="polygon-guide" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={vertices.map(({ x, y }) => `${x * 100},${y * 100}`).join(' ')} />
        </svg>}
        {vertices.map(({ x, y }, i) => <span key={i} className="polygon-vertex" style={{left: `${x * 100}%`, top: `${y * 100}%`}} />)}
        {!draw && draft?.next.points?.map(({ x, y }, i) => <button type="button" key={i} className="polygon-vertex"
          style={{left: `${x * 100}%`, top: `${y * 100}%`}} aria-label={`Vertex ${i + 1}`}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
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
      </div></CanvasViewport></div> : <div className="canvas-empty">
        <p className="notice">Attach an image to start working on this canvas.</p>
        <Button variant="outline" onClick={openInspector}>Open Inspector</Button>
      </div>}
      {inspectorTarget && createPortal(<>
      {notice && (notice.error ? <ErrorAlert>{notice.text}</ErrorAlert> : <p className="notice" role="status">{notice.text}</p>)}
      {!draft && !current && <div className="hotspot-list">
        <Button variant="outline" size="sm" disabled={!imageLoaded || pending} onClick={() => begin(null, 'rectangle')}><MousePointer aria-hidden="true" />New hotspot</Button>
        <Button variant="outline" size="sm" disabled={!imageLoaded || pending} onClick={() => begin(null, 'polygon')}><Scan aria-hidden="true" />New polygon</Button>
      </div>}
      {current && !draft && <section className="hotspot-inspection">
        <dl className="facts">
          <div><dt>Trigger</dt><dd>{!current.bounds ? 'Unplaced' : current.points ? 'Polygon' : 'Rectangle'}</dd></div>
          <div><dt>Destination</dt><dd>{game.scenes?.find(({ id }) => id === current.destinationSceneId)?.title ?? current.destinationSceneId ?? 'None'}</dd></div>
          <div><dt>Interaction</dt><dd>{current.interaction?.type ?? 'None'}</dd></div>
        </dl>
        <Button variant="outline" onClick={() => begin(current)}><Pencil aria-hidden="true" />{current.bounds ? 'Edit hotspot' : 'Place trigger'}</Button>
      </section>}
      {draft && <form className="hotspot-form" aria-label="Hotspot settings" onSubmit={(event) => { event.preventDefault(); void save(event.currentTarget); }}>
        <h2>Hotspot settings</h2>
        <label>Label<Input required maxLength={120} value={draft.next.label}
          onChange={(event) => setDraft({ ...draft, next: { ...draft.next, label: event.target.value } })} /></label>
        <label>Hotspot ID<Input required pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" maxLength={64} readOnly={!!draft.previous}
          value={draft.next.id} onChange={(event) => setDraft({ ...draft, next: { ...draft.next, id: event.target.value } })} /></label>
        <SelectField label="Prop" value={draft.next.propId ?? ''} onValueChange={(value) => {
          const { propId: _, ...next } = draft.next;
          setDraft({ ...draft, next: value ? { ...next, propId: value } : next });
        }} options={[{ value: '', label: 'None' }, ...scene.props.map(({ id, label }) => ({ value: id, label }))]} />
        <SelectField label="Destination" value={draft.next.destinationSceneId ?? ''} options={[
          { value: '', label: 'None' }, ...(game.scenes ?? []).map(({ id, title }) => ({ value: id, label: title })),
        ]} onValueChange={(value) => {
          const { destinationSceneId: _, ...next } = draft.next;
          setDraft({ ...draft, next: value ? { ...next, destinationSceneId: value } : next });
        }} />
        <details className="scene-details"><summary>Interaction data</summary>
          <label>Interaction <Textarea name="interaction" rows={4} spellCheck={false} className="content-json"
            placeholder="Optional interaction JSON" defaultValue={draft.previous?.interaction ? JSON.stringify(draft.previous.interaction, null, 2) : ''} /></label>
        </details>
        <div className="bounds-fields">
          {fields.map((field) => <label key={field}>{field.toUpperCase()}
            <Input aria-label={field} type="number" readOnly={!!draft.next.points} required min={field === 'width' || field === 'height' ? 0.00001 : 0}
              max={1} step="any" value={(draft.next.bounds ?? emptyBounds)[field]} onChange={(event) => {
                setDraft({ ...draft, next: { ...draft.next, bounds: {
                  ...(draft.next.bounds ?? emptyBounds), [field]: event.currentTarget.valueAsNumber || 0,
                } } });
                setDraw(undefined);
              }} />
          </label>)}
        </div>
        <div className="hotspot-list">
          <Button type="submit" disabled={pending || !!draw}>{pending ? <Spinner /> : <Save aria-hidden="true" />}{pending ? 'Saving…' : 'Save hotspot'}</Button>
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
