import { createGameRuntime, type GameState, type GameUpdate } from '@aigdk/engine';
import { contentCatalog, sceneManifest } from '@aigdk/schemas';
import catalog from '../content/catalog.json';
import game from '../content/game.json';
import scenes from '../content/scenes.json';

export const authoredScenes = sceneManifest.parse(scenes);
export const runtime = createGameRuntime(authoredScenes, contentCatalog.parse(catalog));

export interface PuzzleState {
  runtime: GameState;
  cues: GameUpdate['cues'];
  sceneId: string;
  drawerOpen: boolean;
  keyAt: 'drawer' | 'inventory' | 'lock';
  selected: boolean;
  message: string;
}

export function present(update: GameUpdate, message: string, selected = false): PuzzleState {
  const game = update.state;
  return {
    runtime: game, cues: update.cues, sceneId: game.sceneId, drawerOpen: game.flags['drawer-open'] === true,
    keyAt: game.completedPuzzles.includes('unlock-exit') ? 'lock' : game.inventory.includes('brass-key') ? 'inventory' : 'drawer',
    selected: selected && game.inventory.includes('brass-key'), message,
  };
}

export const initialPuzzle = present(runtime.start(game.startSceneId), 'Rain hits the window. The steel exit is locked.');

export function act(state: PuzzleState, action: string, destination?: string): PuzzleState {
  if (state.runtime.active) return state;
  const interaction = () => runtime.clickHotspot(state.runtime, action);
  switch (action) {
    case 'desk-drawer':
      return destination ? present(interaction(), state.keyAt === 'drawer'
        ? 'A brass key lies in the open drawer.' : 'The drawer is still open.', state.selected) : state;
    case 'take-key': {
      const next = interaction();
      return next.state === state.runtime ? state : present(next, 'You take the brass key.');
    }
    case 'select-key':
      return state.keyAt === 'inventory' ? { ...state, cues: [], selected: true, message: 'Brass key selected. Choose where to use it.' } : state;
    case 'exit-lock':
      if (state.keyAt === 'lock') return destination
        ? present(runtime.enterScene(destination, state.runtime), 'You step onto the service landing.') : state;
      return state.keyAt === 'inventory' && state.selected
        ? present(interaction(), 'The bolt slides back. Open the door to step outside.')
        : { ...state, cues: [], message: 'The door is locked. Find and select the key.' };
    default: {
      const next = interaction();
      return next.state === state.runtime && !next.cues.length ? state
        : present(next, action === 'return-to-room' ? 'You return to the signal room.' : state.message, state.selected);
    }
  }
}
