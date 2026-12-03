import type { AssetManifest, ContentCatalog, GameManifest, ProjectDiagnostic, SceneManifest } from '@aigdk/schemas';

export interface GameSummary {
  id: string;
  title: string;
}

export interface GameInspection extends GameSummary {
  game: GameManifest | null;
  assets: AssetManifest | null;
  scenes: SceneManifest | null;
  catalog: ContentCatalog | null;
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
  variantId?: string;
  hotspotId?: string;
  contentId?: string;
  assetId?: string;
}

export type ChatReferenceKind = 'scene' | 'variant' | 'hotspot' | 'point' | 'content' | 'asset' | 'screenshot';

export interface ChatReference {
  kind: ChatReferenceKind;
  id: string;
  sceneId?: string;
  variantId?: string;
  point?: { x: number; y: number };
  markers?: { x: number; y: number }[];
}

export interface ChatReferenceOption {
  key: string;
  label: string;
  reference: ChatReference;
}

export interface NumberedScenePoint {
  sceneId: string;
  variantId?: string;
  x: number;
  y: number;
  number: number;
}

export interface ChatAttachmentContext {
  kind: ChatReferenceKind;
  id: string;
  title: string;
  record: unknown;
  files: string[];
}

export interface ChatRequestAttachment {
  kind: ChatReferenceKind;
  id: string;
  sceneId?: string;
  variantId?: string;
  point?: { x: number; y: number };
  markers?: { x: number; y: number }[];
  imageDataUrl?: string;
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
export type CatalogIcon = {
  pack: string;
  name: string;
  title: string;
  library: string;
  source: string;
  license: string;
  licenseUrl: string;
  needsCredit: boolean;
};

export type IconCatalogPage = {
  packs: { id: string; name: string }[];
  icons: CatalogIcon[];
  hasMore: boolean;
};
