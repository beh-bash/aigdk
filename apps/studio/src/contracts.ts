import type { AssetManifest, GameManifest, ProjectDiagnostic, SceneManifest } from '@aigdk/schemas';

export interface GameSummary {
  id: string;
  title: string;
}

export interface GameInspection extends GameSummary {
  game: GameManifest | null;
  assets: AssetManifest | null;
  scenes: SceneManifest | null;
  diagnostics: ProjectDiagnostic[];
}

export interface StudioWorkspace {
  application: 'aigdk-studio';
  games: GameSummary[];
  selected: GameInspection | null;
}
