import type { ContentRecord } from '@aigdk/schemas';

export const worldKinds = ['location', 'character', 'creature', 'group', 'item'] as const;
export const storyKinds = ['dialogue', 'beat', 'puzzle', 'encounter'] as const;
export const contentLabels: Record<ContentRecord['kind'], string> = {
  location: 'Locations', character: 'Characters', creature: 'Creatures', group: 'Groups', item: 'Items',
  dialogue: 'Dialogue', beat: 'Story beats', puzzle: 'Puzzles', encounter: 'Encounters',
};
export const worldKind = (kind: ContentRecord['kind']) => worldKinds.some((entry) => entry === kind);
