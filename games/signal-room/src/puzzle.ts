export interface PuzzleState {
  sceneId: string;
  drawerOpen: boolean;
  keyAt: 'drawer' | 'inventory' | 'lock';
  selected: boolean;
  message: string;
}

export const initialPuzzle: PuzzleState = {
  sceneId: 'signal-room',
  drawerOpen: false,
  keyAt: 'drawer',
  selected: false,
  message: 'Rain hits the window. The steel exit is locked.',
};

export function act(state: PuzzleState, action: string, destination?: string): PuzzleState {
  switch (action) {
    case 'desk-drawer':
      return destination ? { ...state, drawerOpen: true, sceneId: destination,
        message: state.keyAt === 'drawer' ? 'A brass key lies in the open drawer.' : 'The drawer is still open.' } : state;
    case 'take-key':
      return state.sceneId === 'desk-drawer' && state.keyAt === 'drawer'
        ? { ...state, keyAt: 'inventory', selected: false, message: 'You take the brass key.' } : state;
    case 'select-key':
      return state.keyAt === 'inventory'
        ? { ...state, selected: true, message: 'Brass key selected. Choose where to use it.' } : state;
    case 'exit-lock':
      if (state.keyAt === 'lock') return destination
        ? { ...state, sceneId: destination, message: 'You step onto the service landing.' } : state;
      return state.keyAt === 'inventory' && state.selected
        ? { ...state, keyAt: 'lock', selected: false, message: 'The bolt slides back. Open the door to step outside.' }
        : { ...state, message: 'The door is locked. Find and select the key.' };
    default:
      return destination ? { ...state, sceneId: destination, message: 'You return to the signal room.' } : state;
  }
}
