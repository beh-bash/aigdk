import { Howl } from 'howler';
import type { SceneManifest } from '@aigdk/schemas';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LuArchive, LuArrowLeft, LuDoorOpen, LuExpand, LuLockKeyhole, LuPause, LuPlay, LuRotateCcw, LuShrink, LuX } from 'react-icons/lu';
import game from '../content/game.json';
import scenes from '../content/scenes.json';
import background from './assets/signal-station.jpg';
import roomOpen from './assets/signal-station-open.jpg';
import drawerOpen from './assets/drawer-open.jpg';
import serviceLanding from './assets/service-landing.jpg';
import brassKey from './assets/brass-key.png';
import unlockSound from './assets/lock-click.wav';
import { act, initialPuzzle } from './puzzle.ts';
import { ScenePlate } from './scene-plate.tsx';
import './styles.css';

const authoredScenes: SceneManifest = scenes;
const plates = new Map([
  ['signal-station', background], ['signal-station-open', roomOpen],
  ['drawer-open', drawerOpen], ['service-landing', serviceLanding],
]);

function SignalRoom() {
  const [puzzle, setPuzzle] = useState(initialPuzzle);
  const [menu, setMenu] = useState<'inventory' | 'pause' | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const chime = useRef<Howl | null>(null);

  useEffect(() => {
    const sound = new Howl({ src: [unlockSound], format: ['wav'], volume: 0.55 });
    chime.current = sound;
    return () => { chime.current = null; sound.unload(); };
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
    const next = act(puzzle, action, destination);
    if (puzzle.keyAt !== 'lock' && next.keyAt === 'lock') chime.current?.play();
    setPuzzle(next);
  }

  const hasKey = puzzle.keyAt === 'inventory';
  const unlocked = puzzle.keyAt === 'lock';
  const scene = authoredScenes.find(({ id }) => id === puzzle.sceneId);
  if (!scene) return <p>Scene unavailable.</p>;
  const plate = scene.id === 'signal-room' && puzzle.drawerOpen ? roomOpen :
    plates.get(scene.references[0]?.assetId ?? '') ?? background;
  return (
    <main className="game-layout">
      <section className="scene-window" aria-label={scene.title}>
        <ScenePlate source={plate} description={scene.summary} />
        {scene.hotspots.map(({ id, label, bounds, points, destinationSceneId, propId }) => {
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
              onClick={() => { if (!menu) dispatch(id, destinationSceneId); }}
            >
              {hasKeyArt ? <img className="scene-key" src={brassKey} alt="" draggable={false} />
                : <span className="hotspot-icon" aria-hidden="true"><Icon /></span>}
            </button>
          );
        })}
        <header className="game-hud">
          <p className="game-status" role="status">{puzzle.message}</p>
          <nav className="game-actions" aria-label="Game controls">
            <button className="icon-button" type="button" aria-label="Inventory" title="Inventory" onClick={() => setMenu('inventory')}>
              {puzzle.selected ? <img src={brassKey} alt="" /> : <LuArchive aria-hidden="true" />}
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
      </section>

      <dialog ref={dialog} className="game-menu" aria-labelledby="menu-title" onClose={() => setMenu(null)}>
        <h2 id="menu-title" className="sr-only">{menu === 'inventory' ? 'Inventory' : 'Paused'}</h2>
        {menu === 'inventory' && (hasKey
          ? <button className="icon-button inventory-item" type="button" aria-label="Brass key" title="Brass key"
            aria-pressed={puzzle.selected} onClick={() => {
            dispatch('select-key');
            setMenu(null);
          }}><img src={brassKey} alt="" draggable={false} /></button>
          : <span className="empty-inventory" role="status"><LuArchive aria-hidden="true" /><span className="sr-only">Your inventory is empty.</span></span>)}
        <button className="icon-button" type="button" aria-label={menu === 'inventory' ? 'Close inventory' : 'Resume'}
          title={menu === 'inventory' ? 'Close inventory' : 'Resume'} onClick={() => setMenu(null)}>
          {menu === 'inventory' ? <LuX aria-hidden="true" /> : <LuPlay aria-hidden="true" />}
        </button>
        {menu === 'pause' && <button className="icon-button" type="button" aria-label="Restart game" title="Restart game" onClick={() => {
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
