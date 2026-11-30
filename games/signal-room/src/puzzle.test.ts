import { expect, test } from 'vitest';
import { act, initialPuzzle } from './puzzle.ts';

test('keeps the drawer open and moves one key from its drawer through the lock to the landing', () => {
  expect(act(initialPuzzle, 'exit-lock', 'service-landing').keyAt).toBe('drawer');
  expect(act(initialPuzzle, 'take-key')).toBe(initialPuzzle);
  const drawer = act(initialPuzzle, 'desk-drawer', 'desk-drawer');
  expect(drawer).toMatchObject({ drawerOpen: true, sceneId: 'desk-drawer', keyAt: 'drawer' });
  const pickedUp = act(drawer, 'take-key');
  expect(pickedUp.keyAt).toBe('inventory');
  expect(act(pickedUp, 'take-key')).toBe(pickedUp);
  const returned = act(pickedUp, 'return-to-room', 'signal-room');
  expect(returned).toMatchObject({ drawerOpen: true, sceneId: 'signal-room', keyAt: 'inventory' });
  expect(act(returned, 'exit-lock').keyAt).toBe('inventory');
  const opened = act(act(returned, 'select-key'), 'exit-lock', 'service-landing');
  expect(opened).toMatchObject({ keyAt: 'lock', selected: false, sceneId: 'signal-room' });
  expect(act(opened, 'select-key')).toBe(opened);
  expect(act(opened, 'exit-lock', 'service-landing')).toMatchObject({ keyAt: 'lock', sceneId: 'service-landing' });
});
