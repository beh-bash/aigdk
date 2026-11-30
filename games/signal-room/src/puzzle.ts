export interface PuzzleState {
  keyAt: 'desk' | 'inventory' | 'lock';
  selected: boolean;
  message: string;
}

export const initialPuzzle: PuzzleState = {
  keyAt: 'desk',
  selected: false,
  message: 'Rain hits the window. The steel exit is locked.',
};

export function act(state: PuzzleState, action: string): PuzzleState {
  switch (action) {
    case 'desk':
      return state.keyAt === 'desk'
        ? { keyAt: 'inventory', selected: false, message: 'You pick up the brass key from the desk.' }
        : state;
    case 'select-key':
      return state.keyAt === 'inventory'
        ? { ...state, selected: true, message: 'Brass key selected. Choose where to use it.' }
        : state;
    case 'exit-lock':
      if (state.keyAt === 'lock') return state;
      return state.keyAt === 'inventory' && state.selected
        ? { keyAt: 'lock', selected: false, message: 'The bolt slides back. The exit is unlocked.' }
        : { ...state, message: 'The door is locked. Find and select the key.' };
    default:
      return state;
  }
}
