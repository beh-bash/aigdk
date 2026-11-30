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

export type Hotspot = SceneManifest[number]['hotspots'][number];

export interface ChatSelection {
  sceneId?: string;
  hotspotId?: string;
}

export interface ChatThread {
  id: string;
  title: string;
}

export interface ChatExchange {
  text: string;
  context?: string | undefined;
  reply: string;
  notice?: string;
}

export interface ChatHistory {
  thread: ChatThread;
  exchanges: ChatExchange[];
  nextCursor: string | null;
}

export type ChatEvent =
  | { type: 'thread'; thread: ChatThread }
  | { type: 'delta'; text: string }
  | { type: 'activity'; text: string }
  | { type: 'done' }
  | { type: 'error'; text: string; code?: 'thread-busy' };
