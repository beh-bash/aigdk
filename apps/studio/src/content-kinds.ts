import type { ContentRecord } from '@aigdk/schemas';

export const contentKinds = ['location', 'character', 'creature', 'group', 'item', 'dialogue', 'beat', 'puzzle', 'encounter'] as const;
export const contentLabels: Record<ContentRecord['kind'], string> = {
  location: 'Locations', character: 'Characters', creature: 'Creatures', group: 'Groups', item: 'Items',
  dialogue: 'Dialogue', beat: 'Story beats', puzzle: 'Interactables', encounter: 'Encounters',
};
export const contentSingular: Record<ContentRecord['kind'], string> = {
  location: 'location', character: 'character', creature: 'creature', group: 'group', item: 'item',
  dialogue: 'dialogue', beat: 'story beat', puzzle: 'interactable', encounter: 'encounter',
};

export const contentDescriptions: Partial<Record<ContentRecord['kind'], string>> = {
  puzzle: 'Reusable rules for things the player can operate, from a switch to a multi-step puzzle.',
  beat: 'Named sets of effects that advance the story when triggered.',
  encounter: 'Situations with participants and named outcomes, such as a negotiation or a fight.',
};
