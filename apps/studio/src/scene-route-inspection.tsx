import { useLayoutEffect, useRef } from 'react';
import type { GameCondition } from '@aigdk/schemas';
import type { GameInspection } from './contracts.ts';
import type { SceneRoute } from './scene-flow-layout.ts';

function describe(condition: GameCondition, title: (id: string) => string) {
  switch (condition.type) {
    case 'has-item': return 'Has ' + title(condition.itemId);
    case 'flag': return condition.id + (condition.value ? ' is set' : ' is clear');
    case 'puzzle-complete': return 'Completed ' + title(condition.puzzleId);
    case 'in-scene': return 'In ' + title(condition.sceneId);
  }
}

export function SceneRouteInspection({ route, game, showScene }: {
  route: SceneRoute;
  game: GameInspection;
  showScene: (sceneId: string) => void;
}) {
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => { panel.current?.focus(); }, [route.id]);
  const title = (id: string) => game.catalog?.find((record) => record.id === id)?.title
    ?? game.scenes?.find((scene) => scene.id === id)?.title ?? id;

  return <section ref={panel} tabIndex={-1} aria-label="Selected route" className="scene-details">
    <h2>{route.label}</h2>
    <dl className="facts">
      <div><dt>Source</dt><dd>{title(route.source)}</dd></div>
      <div><dt>Destination</dt><dd><button type="button" className="record-link" onClick={() => showScene(route.target)}>{title(route.target)}</button></dd></div>
      <div><dt>{route.kind === 'entrance' ? 'Entrance ID' : 'Hotspot ID'}</dt><dd><code>{route.recordId}</code></dd></div>
    </dl>
    {!!route.conditions?.length && <ul aria-label="Requirements" className="list-disc pl-4">
      {route.conditions.map((condition, index) => <li key={index}>{describe(condition, title)}</li>)}
    </ul>}
    {route.viaGameCode && <p className="notice">This hotspot declares a destination and runs an interaction. Check the game code or Playtest to verify when it can be reached.</p>}
  </section>;
}
