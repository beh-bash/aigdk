import { Howl } from 'howler';
import type { SceneManifest } from '@aigdk/schemas';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import game from '../content/game.json';
import scenes from '../content/scenes.json';
import background from './assets/signal-station.jpg';
import unlockSound from './assets/lock-click.wav';
import { act, initialPuzzle } from './puzzle.ts';
import { ScenePlate } from './scene-plate.tsx';
import './styles.css';

const scene = scenes.find(({ id }) => id === 'signal-room');
if (!scene) throw new Error('Signal Room scene data is missing.');

function SignalRoom({ scene }: { scene: SceneManifest[number] }) {
  const [puzzle, setPuzzle] = useState(initialPuzzle);
  const [menu, setMenu] = useState<'inventory' | 'pause' | null>(null);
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

  function dispatch(action: string) {
    const next = act(puzzle, action);
    if (puzzle.keyAt !== 'lock' && next.keyAt === 'lock') chime.current?.play();
    setPuzzle(next);
  }

  const hasKey = puzzle.keyAt === 'inventory';
  const unlocked = puzzle.keyAt === 'lock';
  return (
    <main className="game-layout">
      <header className="game-header">
        <h1>{game.title}</h1>
        <nav className="game-actions" aria-label="Game controls">
          <button type="button" onClick={() => setMenu('inventory')}>Inventory <span>{hasKey ? 1 : 0}</span></button>
          <button type="button" onClick={() => setMenu('pause')}>Pause</button>
        </nav>
      </header>

      <section className="scene-window" aria-label={scene.title}>
        <ScenePlate source={background} />
        {scene.hotspots.map(({ id, label, bounds }) => {
          if (id === 'desk' && puzzle.keyAt !== 'desk') return null;
          const isDoor = id === 'exit-lock';
          const name = isDoor && unlocked ? 'Door unlocked'
            : isDoor && puzzle.selected ? 'Use brass key on door' : label;
          return (
            <button
              type="button"
              className="hotspot"
              key={id}
              aria-label={name}
              data-unlocked={isDoor && unlocked}
              style={{
                left: `${bounds.x * 100}%`, top: `${bounds.y * 100}%`,
                width: `${bounds.width * 100}%`, height: `${bounds.height * 100}%`,
              }}
              onClick={() => { if (!menu) dispatch(id); }}
            >
              <span className="hotspot-mark" aria-hidden="true" />
            </button>
          );
        })}
      </section>

      <footer className="game-status">
        <p role="status">{puzzle.message}</p>
        {puzzle.selected && <span className="selected-item">Brass key selected</span>}
      </footer>

      <dialog ref={dialog} className="game-menu" aria-labelledby="menu-title" onClose={() => setMenu(null)}>
        <header>
          <h2 id="menu-title">{menu === 'inventory' ? 'Inventory' : 'Paused'}</h2>
          <button type="button" onClick={() => setMenu(null)}>{menu === 'inventory' ? 'Close' : 'Resume'}</button>
        </header>
        {menu === 'inventory' && (hasKey
          ? <button className="inventory-item" type="button" aria-pressed={puzzle.selected} onClick={() => {
            dispatch('select-key');
            setMenu(null);
          }}>Brass key</button>
          : <p>Your inventory is empty.</p>)}
        {menu === 'pause' && <button type="button" onClick={() => {
          setPuzzle(initialPuzzle);
          setMenu(null);
        }}>Restart scene</button>}
      </dialog>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing game root.');
document.title = game.title;
createRoot(root).render(<SignalRoom scene={scene} />);
