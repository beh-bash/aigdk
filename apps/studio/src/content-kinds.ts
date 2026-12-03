import type { ContentRecord } from '@aigdk/schemas';

export const contentKinds = ['location', 'character', 'creature', 'group', 'item', 'dialogue', 'beat', 'puzzle', 'encounter'] as const;
export const contentLabels: Record<ContentRecord['kind'], string> = {
  location: 'Locations', character: 'Characters', creature: 'Creatures', group: 'Groups', item: 'Items',
  dialogue: 'Dialogue', beat: 'Story beats', puzzle: 'Puzzles', encounter: 'Encounters',
};
export const contentSingular: Record<ContentRecord['kind'], string> = {
  location: 'location', character: 'character', creature: 'creature', group: 'group', item: 'item',
  dialogue: 'dialogue', beat: 'story beat', puzzle: 'puzzle', encounter: 'encounter',
};
