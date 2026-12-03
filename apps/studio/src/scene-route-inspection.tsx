import { useLayoutEffect, useRef, useState } from 'react';
import type { GameCondition } from '@aigdk/schemas';
import type { GameInspection } from './contracts.ts';
import type { SceneRoute, SceneRouteBundle } from './scene-flow-layout.ts';
import { ArrowLeft, ArrowRight, Pencil, Trash2 } from './studio-icons.tsx';
import { Button } from './button.tsx';
import { ErrorAlert } from './studio-feedback.tsx';

function describe(condition: GameCondition, title: (id: string) => string) {
  switch (condition.type) {
    case 'has-item': return 'Has ' + title(condition.itemId);
    case 'flag': return condition.id + (condition.value ? ' is set' : ' is clear');
    case 'puzzle-complete': return 'Completed ' + title(condition.puzzleId);
    case 'in-scene': return 'In ' + title(condition.sceneId);
  }
}

export function SceneRouteList({ bundle, game, back, select }: {
  bundle: SceneRouteBundle; game: GameInspection; back: () => void; select: (route: SceneRoute) => void;
}) {
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => { panel.current?.focus(); }, [bundle.id]);
  const sceneName = (id: string) => game.scenes?.find((scene) => scene.id === id)?.title ?? id;
  const recordName = (id: string) => game.catalog?.find((record) => record.id === id)?.title ?? sceneName(id);
  return <section ref={panel} tabIndex={-1} aria-label="Connection routes" className="scene-inspection">
    <header className="scene-inspection-heading">
      <Button variant="ghost" size="xs" onClick={back}><ArrowLeft aria-hidden="true" />Back to scene</Button>
      <h2>{sceneName(bundle.source)} {bundle.twoWay ? '↔' : '→'} {sceneName(bundle.target)}</h2>
    </header>
    <ul className="grid gap-1">
      {bundle.routes.map((route) => <li key={route.id}>
        <Button variant="ghost" className="inspector-record h-auto py-2" onClick={() => select(route)}>
          <span className="grid min-w-0 gap-1 whitespace-normal">
            <strong>{route.label}</strong>
            <small className="text-muted-foreground">{sceneName(route.source)} → {sceneName(route.target)} · {route.unplaced ? 'Draft interaction' : 'Interaction'}</small>
            {route.conditions?.map((condition, index) => <small key={index}>{describe(condition, recordName)}</small>)}
          </span><ArrowRight aria-hidden="true" />
        </Button>
      </li>)}
    </ul>
  </section>;
}

export function SceneRouteInspection({ route, game, showScene, back, edit, editLinked, remove }: {
  route: SceneRoute;
  game: GameInspection;
  showScene: (sceneId: string) => void;
  back: () => void;
  edit: () => Promise<void>;
  editLinked: (id: string) => void;
  remove: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  useLayoutEffect(() => { panel.current?.focus(); }, [route.id]);
  const sceneTitle = (id: string) => game.scenes?.find((scene) => scene.id === id)?.title ?? id;
  const title = (id: string) => game.catalog?.find((record) => record.id === id)?.title
    ?? sceneTitle(id);

  return <section ref={panel} tabIndex={-1} aria-label="Selected route" className="scene-inspection">
    <header className="scene-inspection-heading">
      <Button variant="ghost" size="xs" onClick={back}><ArrowLeft aria-hidden="true" />Back to routes</Button>
      <p>{route.unplaced ? 'Draft interaction' : 'Interaction route'}</p>
      <h2>{route.label}</h2>
    </header>
    {([['From', route.source], ['To', route.target]] as const).map(([label, sceneId]) => {
      const name = sceneTitle(sceneId);
      return <section key={label} className="route-inspector-detail">
        <h3>{label}</h3>
        <Button variant="outline" className="inspector-record" aria-label={label + ' ' + name} onClick={() => showScene(sceneId)}>
          <span className="truncate">{name}</span><ArrowRight aria-hidden="true" />
        </Button>
      </section>;
    })}
    {!!route.conditions?.length && <section className="route-inspector-detail">
      <h3>Requirements</h3>
      <ul aria-label="Requirements" className="list-disc pl-4">{route.conditions.map((condition, index) =>
        <li key={index}>{describe(condition, title)}</li>)}</ul>
    </section>}
    {route.unplaced && <p className="notice">Place a trigger on Canvas to make this route playable.</p>}
    {route.viaGameCode && <p className="notice">This hotspot runs a game interaction. Check the game code or Playtest to verify when the route is available.</p>}
    {route.shared && <p className="notice">A linked record defines this route. Edit the effects on that record.</p>}
    {error && <ErrorAlert>{error}</ErrorAlert>}
    <div className="hotspot-list">
      <Button variant="outline" disabled={pending} onClick={async () => {
        setPending(true);
        setError(undefined);
        try { await edit(); }
        catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not open the interaction.'); }
        finally { setPending(false); }
      }}><Pencil aria-hidden="true" />
        {route.unplaced ? 'Open draft on Canvas' : 'Open hotspot on canvas'}
      </Button>
      {route.sharedRecordId && <Button variant="outline" onClick={() => editLinked(route.sharedRecordId!)}>Open linked record</Button>}
      {!route.shared && <Button variant="destructive" disabled={pending} onClick={remove}><Trash2 aria-hidden="true" />Delete route</Button>}
    </div>
  </section>;
}
