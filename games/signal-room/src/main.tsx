import { Howl } from 'howler';
import { DialoguePanel } from '@aigdk/ui';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LuArchive, LuArrowLeft, LuDoorOpen, LuExpand, LuLockKeyhole, LuPause, LuPlay, LuRotateCcw, LuShrink, LuX } from 'react-icons/lu';
import game from '../content/game.json';
import background from 'virtual:aigdk-media/signal-station';
import roomOpen from 'virtual:aigdk-media/signal-station-open';
import drawerOpen from 'virtual:aigdk-media/drawer-open';
import serviceLanding from 'virtual:aigdk-media/service-landing';
import brassKey from 'virtual:aigdk-media/brass-key';
import unlockSound from 'virtual:aigdk-media/lock-click';
import { act, authoredScenes, initialPuzzle, present, runtime, type PuzzleState } from './puzzle.ts';
import { ScenePlate } from './scene-plate.tsx';
import './styles.css';

const media = new Map([
  ['signal-station', background], ['signal-station-open', roomOpen],
  ['drawer-open', drawerOpen], ['service-landing', serviceLanding], ['brass-key', brassKey], ['lock-click', unlockSound],
]);

function playCues(sounds: Map<string, Howl>, cues: PuzzleState['cues']) {
  for (const cue of cues) {
    if (cue.type === 'stop-audio') {
      sounds.get(cue.assetId)?.stop();
      continue;
    }
    const source = media.get(cue.assetId);
    if (!source) continue;
    const sound = sounds.get(cue.assetId) ?? new Howl({ src: [source] });
    sounds.set(cue.assetId, sound);
    if (cue.loop && sound.playing()) continue;
    sound.loop(cue.loop ?? false);
    sound.volume(cue.volume ?? 1);
    sound.play();
  }
}

function SignalRoom() {
  const [puzzle, setPuzzle] = useState(initialPuzzle);
  const [menu, setMenu] = useState<'inventory' | 'pause' | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const sounds = useRef(new Map<string, Howl>());

  useEffect(() => {
    const active = sounds.current;
    playCues(active, initialPuzzle.cues);
    return () => { for (const sound of active.values()) sound.unload(); active.clear(); };
  }, []);

  useEffect(() => {
    const panel = dialog.current;
    if (menu && panel && !panel.open) panel.showModal();
    if (!menu && panel?.open) panel.close();
  }, [menu]);

  useEffect(() => {
    function syncFullscreen() {
      setFullscreen(!!document.fullscreenElement);
    }
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  function dispatch(action: string, destination?: string) {
    apply(act(puzzle, action, destination));
  }

  function apply(next: PuzzleState) {
    if (next === puzzle) return;
    playCues(sounds.current, next.cues);
    setPuzzle(next);
  }

  const hasKey = puzzle.keyAt === 'inventory';
  const unlocked = puzzle.keyAt === 'lock';
  const scene = authoredScenes.find(({ id }) => id === puzzle.sceneId);
  if (!scene) return <p>Scene unavailable.</p>;
  const plate = media.get(runtime.backgroundAsset(puzzle.runtime) ?? '') ?? background;
  const dialogue = runtime.dialogueView(puzzle.runtime);
  const encounter = runtime.encounterView(puzzle.runtime);
  const keyArt = media.get(runtime.contentAsset(puzzle.runtime, 'brass-key') ?? '') ?? brassKey;
  return (
    <main className="game-layout">
      <section className="scene-window" aria-label={scene.title}>
        <ScenePlate source={plate} description={scene.summary} />
        {scene.hotspots.map(({ id, label, bounds, points, destinationSceneId, propId }) => {
          if (!bounds) return null;
          if (id === 'take-key' && puzzle.keyAt !== 'drawer') return null;
          const isDoor = id === 'exit-lock';
          const hasKeyArt = scene.props.some((prop) => prop.id === propId && prop.assetId === 'brass-key');
          const name = isDoor && unlocked ? 'Open door to service landing'
            : isDoor && puzzle.selected ? 'Use brass key on door' : label;
          const Icon = id === 'return-to-room' ? LuArrowLeft : isDoor ? (unlocked ? LuDoorOpen : LuLockKeyhole) : LuArchive;
          return (
            <button
              type="button"
              className="hotspot"
              key={id}
              aria-label={name}
              data-polygon={!!points}
              style={{
                left: `${bounds.x * 100}%`, top: `${bounds.y * 100}%`,
                width: `${bounds.width * 100}%`, height: `${bounds.height * 100}%`,
                ...(points && bounds.width > 0 && bounds.height > 0 ? {
                  clipPath: `polygon(${points.map((point) => `${(point.x - bounds.x) * 100 / bounds.width}% ${(point.y - bounds.y) * 100 / bounds.height}%`).join(',')})`,
                } : {}),
              }}
              disabled={!!puzzle.runtime.active}
              onClick={() => { if (!menu) dispatch(id, destinationSceneId); }}
            >
              {hasKeyArt ? <img className="scene-key" src={keyArt} alt="" draggable={false} />
                : <span className="hotspot-icon" aria-hidden="true"><Icon /></span>}
            </button>
          );
        })}
        <header className="game-hud">
          <p className="game-status" role="status">{puzzle.message}</p>
          <nav className="game-actions" aria-label="Game controls">
            <button className="icon-button" type="button" aria-label="Inventory" title="Inventory" onClick={() => setMenu('inventory')}>
              {puzzle.selected ? <img src={keyArt} alt="" /> : <LuArchive aria-hidden="true" />}
              {hasKey && <span className="inventory-count" aria-hidden="true">1</span>}
            </button>
            <button className="icon-button" type="button" aria-label="Pause" title="Pause" onClick={() => setMenu('pause')}>
              <LuPause aria-hidden="true" />
            </button>
            {document.fullscreenEnabled && <button className="icon-button" type="button"
              aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} title={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              onClick={() => {
                const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
                void request.catch(() => undefined);
              }}>
              {fullscreen ? <LuShrink aria-hidden="true" /> : <LuExpand aria-hidden="true" />}
            </button>}
          </nav>
        </header>
        {dialogue && <DialoguePanel speaker={dialogue.speaker} text={dialogue.line.text}
          choices={dialogue.line.choices} portraits={dialogue.portraits} assetUrl={(id) => media.get(id)}
          advance={(choice) => apply(present(runtime.advanceDialogue(puzzle.runtime, choice), puzzle.message, puzzle.selected))} />}
        {encounter && <section className="game-dialogue" aria-label="Encounter"><div className="dialogue-text">
          <strong>{encounter.title}</strong><p>{encounter.summary}</p>
          <div className="dialogue-choices">{encounter.outcomes.map(({ id, label }) => <button key={id} type="button"
            onClick={() => apply(present(runtime.resolveEncounter(puzzle.runtime, id), puzzle.message, puzzle.selected))}>{label}</button>)}</div>
        </div></section>}
      </section>

      <dialog ref={dialog} className="game-menu" aria-labelledby="menu-title" onClose={() => setMenu(null)}>
        <h2 id="menu-title" className="sr-only">{menu === 'inventory' ? 'Inventory' : 'Paused'}</h2>
        {menu === 'inventory' && (hasKey
          ? <button className="icon-button inventory-item" type="button" aria-label="Brass key" title="Brass key"
            aria-pressed={puzzle.selected} onClick={() => {
            dispatch('select-key');
            setMenu(null);
          }}><img src={keyArt} alt="" draggable={false} /></button>
          : <span className="empty-inventory" role="status"><LuArchive aria-hidden="true" /><span className="sr-only">Your inventory is empty.</span></span>)}
        <button className="icon-button" type="button" aria-label={menu === 'inventory' ? 'Close inventory' : 'Resume'}
          title={menu === 'inventory' ? 'Close inventory' : 'Resume'} onClick={() => setMenu(null)}>
          {menu === 'inventory' ? <LuX aria-hidden="true" /> : <LuPlay aria-hidden="true" />}
        </button>
        {menu === 'pause' && <button className="icon-button" type="button" aria-label="Restart game" title="Restart game" onClick={() => {
          for (const sound of sounds.current.values()) sound.stop();
          playCues(sounds.current, initialPuzzle.cues);
          setPuzzle(initialPuzzle);
          setMenu(null);
        }}><LuRotateCcw aria-hidden="true" /></button>}
      </dialog>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing game root.');
document.title = game.title;
createRoot(root).render(<SignalRoom />);
