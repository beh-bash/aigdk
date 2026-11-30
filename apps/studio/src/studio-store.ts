import { create } from 'zustand';
import type { RecordLink, SceneManifest } from '@aigdk/schemas';
import type { AssetSelection } from './asset-navigator.tsx';
import type { StudioWorkspace } from './contracts.ts';
import type { Creation, UploadResult } from './record-creation.tsx';

export const workspaceTabs = ['Overview', 'Scenes', 'Assets'] as const;
type WorkspaceTab = (typeof workspaceTabs)[number];
type SceneView = 'canvas' | 'flow';
type ToolTab = 'inspector' | 'codex';
type Reference = { sceneId: string; index: number };
type Preview = { gameId: string; url: string };
type Draft = { text: string };

type StudioState = {
  requested: string;
  snapshot?: StudioWorkspace | undefined;
  error: string;
  target: Extract<RecordLink, { sceneId: string }> | null;
  assetSelection?: AssetSelection | undefined;
  tab: WorkspaceTab;
  sceneView: SceneView;
  toolsOpen: boolean;
  navigationOpen: boolean;
  toolTab: ToolTab;
  projectsOpen: boolean;
  creation?: Creation['kind'] | undefined;
  chatDraft?: Draft | undefined;
  reference?: Reference | undefined;
  preview?: Preview | undefined;
  playPending: boolean;
  playError: string;
  refresh: number;
};

type StudioActions = {
  receiveWorkspace: (requested: string, revision: number, snapshot: StudioWorkspace) => void;
  failWorkspace: (requested: string, revision: number, error: string) => void;
  refreshWorkspace: () => void;
  chooseGame: (id: string) => void;
  chooseAsset: (gameId: string, selection: AssetSelection) => void;
  chooseScene: (gameId: string, sceneId: string, options?: {
    hotspot?: string | undefined;
    view?: SceneView;
    reference?: number;
    inspect?: boolean;
  }) => void;
  showView: (tab: WorkspaceTab) => void;
  showSceneView: (view: SceneView) => void;
  showTool: (tool: ToolTab) => void;
  prepareDrawing: (showTools: boolean) => void;
  toggleNavigation: () => void;
  toggleTools: () => void;
  setProjectsOpen: (open: boolean) => void;
  setCreation: (kind: Creation['kind'] | undefined) => void;
  completeCreation: (gameId: string, record: Creation, askCodex: boolean) => void;
  draftAuthoring: (gameId: string, kind: Creation['kind'], id: string) => void;
  acceptScenes: (gameId: string, scenes: SceneManifest, clearReference?: boolean) => void;
  acceptAssets: (gameId: string, result: Pick<UploadResult, 'assets' | 'scenes'>) => void;
  startPlaytestRequest: () => void;
  setPreview: (preview: Preview | undefined) => void;
  finishPlaytestRequest: (error?: string) => void;
};

export function recordHref(gameId: string, record: RecordLink): string {
  const query = new URLSearchParams({ game: gameId });
  if (record.kind === 'asset') query.set('asset', record.assetId);
  else {
    query.set('scene', record.sceneId);
    if (record.kind === 'hotspot') query.set('hotspot', record.hotspotId);
  }
  return '?' + query.toString();
}

function authoringDraft(gameId: string, kind: Creation['kind'], id: string) {
  const directory = 'games/' + gameId;
  const text = kind === 'scene'
    ? `Create the scene artwork for the existing scene "${id}" in ${directory}/content/scenes.json. Follow the game's visual direction, register the resulting asset, and attach it as a scene reference.`
    : `Create the media for the existing asset "${id}" in ${directory}/content/assets.json. Follow its description, type, and the game's visual direction. Attach the resulting file to that record.`;
  return { chatDraft: { text }, toolTab: 'codex', toolsOpen: true } as const;
}

const initialQuery = new URLSearchParams(window.location.search);
const assetId = initialQuery.get('asset');
const sceneId = initialQuery.get('scene');
const hotspotId = initialQuery.get('hotspot');

export const useStudio = create<StudioState & { actions: StudioActions }>()((set, get) => {
  const acceptsGame = (id: string) => {
    const { requested, snapshot } = get();
    return snapshot?.selected?.id === id && (!requested || requested === id || !snapshot.games.some((game) => game.id === requested));
  };

  return {
    requested: initialQuery.get('game') ?? '',
    target: !assetId && sceneId
      ? hotspotId ? { kind: 'hotspot', sceneId, hotspotId } : { kind: 'scene', sceneId }
      : null,
    assetSelection: assetId ? { id: assetId, path: initialQuery.get('file') ?? undefined } : undefined,
    tab: assetId ? 'Assets' : 'Scenes',
    sceneView: 'canvas',
    toolTab: 'inspector',
    toolsOpen: window.innerWidth >= 1050,
    navigationOpen: window.innerWidth >= 720,
    projectsOpen: false,
    error: '',
    playPending: false,
    playError: '',
    refresh: 0,
    actions: {
      receiveWorkspace(requested, revision, snapshot) {
        const current = get();
        if (current.requested === requested && current.refresh === revision) set({ snapshot, error: '' });
      },
      failWorkspace(requested, revision, error) {
        const current = get();
        if (current.requested === requested && current.refresh === revision) set({ error });
      },
      refreshWorkspace: () => set(({ refresh }) => ({ refresh: refresh + 1 })),
      chooseGame(id) {
        const url = new URL(window.location.href);
        url.searchParams.set('game', id);
        for (const key of ['asset', 'file', 'scene', 'hotspot']) url.searchParams.delete(key);
        window.history.replaceState(null, '', url);
        set(({ refresh }) => ({
          requested: id, projectsOpen: false, target: null, assetSelection: undefined,
          chatDraft: undefined, reference: undefined, creation: undefined, error: '', refresh: refresh + 1,
        }));
      },
      chooseAsset(gameId, selection) {
        if (!acceptsGame(gameId)) return;
        const url = new URL(recordHref(gameId, { kind: 'asset', assetId: selection.id }), window.location.href);
        if (selection.path) url.searchParams.set('file', selection.path);
        window.history.replaceState(null, '', url);
        set({ assetSelection: selection });
      },
      chooseScene(gameId, sceneId, { hotspot, view, reference, inspect } = {}) {
        if (!acceptsGame(gameId)) return;
        const target = hotspot ? { kind: 'hotspot', sceneId, hotspotId: hotspot } as const
          : { kind: 'scene', sceneId } as const;
        window.history.replaceState(null, '', recordHref(gameId, target));
        set({
          target,
          reference: reference === undefined ? undefined : { sceneId, index: reference },
          ...(view && { tab: 'Scenes', sceneView: view }),
          ...(inspect && { toolTab: 'inspector', toolsOpen: true }),
        });
      },
      showView: (tab) => set({ tab }),
      showSceneView: (sceneView) => set({ sceneView, tab: 'Scenes' }),
      showTool: (toolTab) => set({ toolTab, toolsOpen: true }),
      prepareDrawing: (toolsOpen) => set({ tab: 'Scenes', sceneView: 'canvas', toolTab: 'inspector', toolsOpen }),
      toggleNavigation: () => set(({ navigationOpen }) => ({ navigationOpen: !navigationOpen })),
      toggleTools: () => set(({ toolsOpen }) => ({ toolsOpen: !toolsOpen })),
      setProjectsOpen: (projectsOpen) => set({ projectsOpen }),
      setCreation: (creation) => set({ creation }),
      completeCreation(gameId, record, askCodex) {
        const { snapshot, refresh } = get();
        if (!acceptsGame(gameId) || !snapshot?.selected) return;
        const scene = record.kind === 'scene' ? { kind: 'scene', sceneId: record.id } as const : undefined;
        const link = scene ?? { kind: 'asset', assetId: record.id } as const;
        window.history.replaceState(null, '', recordHref(gameId, link));
        set({
          snapshot: { ...snapshot, selected: { ...snapshot.selected,
            ...(record.kind === 'scene' ? { scenes: record.scenes } : { assets: record.assets }),
          } },
          refresh: refresh + 1,
          creation: undefined,
          ...(scene
            ? { target: scene, reference: undefined, tab: 'Scenes', sceneView: 'canvas', toolTab: 'inspector', toolsOpen: true }
            : { assetSelection: { id: record.id }, tab: 'Assets' }),
          ...(askCodex && authoringDraft(gameId, record.kind, record.id)),
        });
      },
      draftAuthoring(gameId, kind, id) {
        if (!acceptsGame(gameId)) return;
        set(authoringDraft(gameId, kind, id));
      },
      acceptScenes(gameId, scenes, clearReference = false) {
        const { snapshot, refresh } = get();
        if (!acceptsGame(gameId) || !snapshot?.selected) return;
        set({
          snapshot: { ...snapshot, selected: { ...snapshot.selected, scenes } },
          refresh: refresh + 1,
          ...(clearReference && { reference: undefined }),
        });
      },
      acceptAssets(gameId, { assets, scenes }) {
        const { snapshot, refresh } = get();
        if (!acceptsGame(gameId) || !snapshot?.selected) return;
        set({
          snapshot: { ...snapshot, selected: { ...snapshot.selected, assets, ...(scenes ? { scenes } : {}) } },
          refresh: refresh + 1,
        });
      },
      startPlaytestRequest: () => set({ playPending: true, playError: '' }),
      setPreview: (preview) => set({ preview }),
      finishPlaytestRequest: (playError = '') => set({ playPending: false, playError }),
    },
  };
});
