import type { AssetManifest, GameManifest } from '@aigdk/schemas';

export interface GameSummary {
  id: string;
  title: string;
}

export interface GameInspection extends GameSummary {
  game: GameManifest | null;
  assets: AssetManifest | null;
  errors: string[];
}

export interface StudioWorkspace {
  application: 'aigdk-studio';
  games: GameSummary[];
  selected: GameInspection | null;
}
