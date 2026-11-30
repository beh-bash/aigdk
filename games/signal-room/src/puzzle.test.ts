import { expect, test } from 'vitest';
import { act, initialPuzzle } from './puzzle.ts';

test('moves one key from the scene to inventory and then to the lock', () => {
  expect(act(initialPuzzle, 'exit-lock').keyAt).toBe('desk');
  const pickedUp = act(initialPuzzle, 'desk');
  expect(pickedUp.keyAt).toBe('inventory');
  expect(act(pickedUp, 'desk')).toBe(pickedUp);
  expect(act(pickedUp, 'exit-lock').keyAt).toBe('inventory');
  const opened = act(act(pickedUp, 'select-key'), 'exit-lock');
  expect(opened).toMatchObject({ keyAt: 'lock', selected: false });
  expect(act(opened, 'desk')).toBe(opened);
  expect(act(opened, 'select-key')).toBe(opened);
  expect(act(opened, 'exit-lock')).toBe(opened);
});
