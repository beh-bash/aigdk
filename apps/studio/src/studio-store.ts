import { create } from 'zustand';
import type { ContentCatalog, ContentRecord, RecordLink, SceneManifest } from '@aigdk/schemas';
import type { RecordRemoval, RemovalResult } from '@aigdk/devkit/project';
import type { AssetSelection } from './asset-navigator.tsx';
import type { StudioWorkspace } from './contracts.ts';
import type { Creation, UploadResult } from './record-creation.tsx';
import { contentKinds } from './content-kinds.ts';

const workspaceTabs = ['Project', 'Scenes', 'Flow', 'Content', 'Assets'] as const;
export const projectSections = {
  summary: 'Summary',
  'visual-direction': 'Visual direction',
  validation: 'Validation',
} as const;
export type ProjectSection = keyof typeof projectSections;
const toolsWidthKey = 'aigdk-studio-tools-width';
const recentProjectsKey = 'aigdk-studio-recent-projects';
export const minNavigationWidth = 176;
export const maxNavigationWidth = 360;
export const sidebarOverlayQuery = '(max-width: 1049px)';

export function clampNavigationWidth(width: number) {
  return Math.round(Math.min(maxNavigationWidth, Math.max(minNavigationWidth, width)));
}

function readToolsWidth() {
  try {
    const width = Number(localStorage.getItem(toolsWidthKey));
    if (width > 0 && Number.isFinite(width)) return width;
  } catch {
    // Use the responsive default when browser storage is unavailable.
  }
}
function readRecentProjects(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(recentProjectsKey) ?? 'null');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string').slice(0, 5) : [];
  } catch { return []; }
}

function saveRecentProjects(projects: string[]) {
  try { localStorage.setItem(recentProjectsKey, JSON.stringify(projects)); } catch {
    // Recent projects are still available for this visit.
  }
}
type WorkspaceTab = (typeof workspaceTabs)[number];
type SceneView = Extract<WorkspaceTab, 'Scenes' | 'Flow'>;
type ToolTab = 'inspector' | 'codex';
type Reference = { sceneId: string; index: number };
type Preview = { gameId: string; url: string };
type Draft = { text: string };

type StudioState = {
  requested: string;
  snapshot?: StudioWorkspace | undefined;
  error: string;
  target: Extract<RecordLink, { sceneId: string }> | null;
  variantId?: string | undefined;
  contentId?: string | undefined;
  contentKind: ContentRecord['kind'];
  assetSelection?: AssetSelection | undefined;
  tab: WorkspaceTab;
  sceneView: SceneView;
  projectSection: ProjectSection;
  settingsOpen: boolean;
  sidebarsOverlay: boolean;
  toolsOpen: boolean;
  navigationOpen: boolean;
  navigationWidth: number | undefined;
  toolsWidth: number | undefined;
  toolTab: ToolTab;
  projectsOpen: boolean;
  recentProjects: string[];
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
  projectArchived: (id: string) => void;
  chooseAsset: (gameId: string, selection: AssetSelection) => void;
  showContentKind: (gameId: string, kind: ContentRecord['kind']) => void;
  chooseContent: (gameId: string, record: ContentRecord) => void;
  acceptCatalog: (gameId: string, catalog: ContentCatalog, record: ContentRecord) => void;
  chooseScene: (gameId: string, sceneId: string, options?: {
    hotspot?: string | undefined;
    variant?: string | null;
    openCanvas?: boolean;
    reference?: number;
    inspect?: boolean;
  }) => void;
  showProject: () => void;
  showScenes: () => void;
  showGameContent: () => void;
  showAssets: () => void;
  showSceneView: (view: SceneView) => void;
  showProjectSection: (section: ProjectSection, closeNavigation: boolean) => void;
  toggleSettings: () => void;
  showTool: (tool: ToolTab) => void;
  revealInspector: () => void;
  prepareDrawing: (showTools: boolean) => void;
  setSidebarLayout: (overlay: boolean) => void;
  toggleNavigation: () => void;
  resizeNavigation: (width: number) => void;
  resizeTools: (width: number) => void;
  toggleTools: () => void;
  setProjectsOpen: (open: boolean) => void;
  setCreation: (kind: Creation['kind'] | undefined) => void;
  completeCreation: (gameId: string, record: Creation, askCodex: boolean) => void;
  draftAuthoring: (gameId: string, kind: Creation['kind'], id: string) => void;
  draftConnection: (gameId: string, sourceId: string, targetId: string) => void;
  acceptRemoval: (gameId: string, record: RecordRemoval, result: RemovalResult) => void;
  acceptScenes: (gameId: string, scenes: SceneManifest, clearReference?: boolean) => void;
  acceptAssets: (gameId: string, result: Pick<UploadResult, 'assets' | 'scenes'>) => void;
  startPlaytestRequest: () => void;
  setPreview: (preview: Preview | undefined) => void;
  finishPlaytestRequest: (error?: string) => void;
};

export function recordHref(gameId: string, record: RecordLink): string {
  const query = new URLSearchParams({ game: gameId });
  if (record.kind === 'asset') query.set('asset', record.assetId);
  else if (record.kind === 'content') query.set('record', record.contentId);
  else {
    query.set('scene', record.sceneId);
    if (record.kind === 'hotspot') query.set('hotspot', record.hotspotId);
  }
  return '?' + query.toString();
}

function authoringDraft(gameId: string, kind: Creation['kind'], id: string) {
  const directory = 'games/' + gameId;
  const text = kind === 'scene'
    ? `Create the scene artwork for the existing scene "${id}" in ${directory}/content/scenes.json. Follow the game's visual direction. Save the original in assets/masters/images, register it with automatic delivery, and add the scene reference.`
    : `Create the media for the existing asset "${id}" in ${directory}/content/assets.json. Follow its description, type, and the game's visual direction. Save the original in the matching assets/masters subfolder and attach it to the same record with automatic delivery.`;
  return { chatDraft: { text }, toolTab: 'codex', toolsOpen: true } as const;
}

const initialQuery = new URLSearchParams(window.location.search);
const assetId = initialQuery.get('asset');
const sceneId = initialQuery.get('scene');
const hotspotId = initialQuery.get('hotspot');
const contentId = initialQuery.get('record') ?? undefined;
const collection = contentKinds.find((kind) => kind === initialQuery.get('collection'));

export const useStudio = create<StudioState & { actions: StudioActions }>()((set, get) => {
  const startsWithOverlays = window.matchMedia(sidebarOverlayQuery).matches;
  let dockedSidebars = { navigationOpen: true, toolsOpen: true };
  const acceptsGame = (id: string) => {
    const { requested, snapshot } = get();
    return snapshot?.selected?.id === id && (!requested || requested === id || !snapshot.games.some((game) => game.id === requested));
  };

  function projectSelection(id: string) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('game', id);
    else url.searchParams.delete('game');
    for (const key of ['asset', 'file', 'scene', 'hotspot', 'variant', 'record', 'collection']) url.searchParams.delete(key);
    window.history.replaceState(null, '', url);
    return {
      requested: id, target: null, variantId: undefined, assetSelection: undefined,
      contentId: undefined, contentKind: 'location' as const,
      chatDraft: undefined, reference: undefined, creation: undefined, projectSection: 'summary' as const, settingsOpen: false, error: '',
    };
  }

  return {
    requested: initialQuery.get('game') ?? '',
    target: !assetId && sceneId
      ? hotspotId ? { kind: 'hotspot', sceneId, hotspotId } : { kind: 'scene', sceneId }
      : null,
    variantId: !assetId && sceneId ? initialQuery.get('variant') ?? undefined : undefined,
    assetSelection: assetId ? { id: assetId, path: initialQuery.get('file') ?? undefined } : undefined,
    contentId,
    contentKind: collection ?? 'location',
    tab: assetId ? 'Assets' : contentId || collection ? 'Content' : 'Scenes',
    sceneView: 'Scenes',
    projectSection: 'summary',
    settingsOpen: false,
    toolTab: 'inspector',
    sidebarsOverlay: startsWithOverlays,
    toolsOpen: !startsWithOverlays,
    navigationOpen: !startsWithOverlays,
    navigationWidth: undefined,
    toolsWidth: readToolsWidth(),
    projectsOpen: false,
    recentProjects: readRecentProjects(),
    error: '',
    playPending: false,
    playError: '',
    refresh: 0,
    actions: {
      receiveWorkspace(requested, revision, snapshot) {
        const current = get();
        if (current.requested !== requested || current.refresh !== revision) return;
        const record = !current.snapshot && snapshot.selected?.catalog?.find(({ id }) => id === current.contentId);
        const selectedId = snapshot.selected?.id;
        const recentProjects = selectedId && selectedId !== current.recentProjects[0]
          ? [selectedId, ...current.recentProjects.filter((id) => id !== selectedId)].slice(0, 5) : current.recentProjects;
        if (recentProjects !== current.recentProjects) saveRecentProjects(recentProjects);
        set({ snapshot, error: '', recentProjects,
          ...(record && { tab: 'Content', contentKind: record.kind }) });
      },
      failWorkspace(requested, revision, error) {
        const current = get();
        if (current.requested === requested && current.refresh === revision) set({ error });
      },
      refreshWorkspace: () => set(({ refresh }) => ({ refresh: refresh + 1 })),
      chooseGame(id) {
        set(({ refresh }) => ({ ...projectSelection(id), projectsOpen: false, refresh: refresh + 1 }));
      },
      projectArchived(id) {
        const { requested, snapshot, recentProjects, preview, refresh } = get();
        const games = snapshot?.games.filter((project) => project.id !== id) ?? [];
        const selected = snapshot?.selected?.id === id ? null : snapshot?.selected ?? null;
        const nextRecents = recentProjects.filter((project) => project !== id);
        saveRecentProjects(nextRecents);
        set({
          ...((!selected || requested === id) && projectSelection(selected?.id ?? games[0]?.id ?? '')),
          ...(snapshot && { snapshot: { ...snapshot, games, selected } }),
          ...(preview?.gameId === id && { preview: undefined, playError: '' }),
          recentProjects: nextRecents, refresh: refresh + 1,
        });
      },
      chooseAsset(gameId, selection) {
        if (!acceptsGame(gameId)) return;
        const url = new URL(recordHref(gameId, { kind: 'asset', assetId: selection.id }), window.location.href);
        if (selection.path) url.searchParams.set('file', selection.path);
        window.history.replaceState(null, '', url);
        set({ assetSelection: selection, tab: 'Assets' });
      },
      showContentKind(gameId, kind) {
        if (!acceptsGame(gameId)) return;
        window.history.replaceState(null, '', '?' + new URLSearchParams({ game: gameId, collection: kind }));
        set({ contentId: undefined, contentKind: kind, tab: 'Content' });
      },
      chooseContent(gameId, record) {
        if (!acceptsGame(gameId)) return;
        window.history.replaceState(null, '', recordHref(gameId, { kind: 'content', contentId: record.id }));
        set({ contentId: record.id, contentKind: record.kind, tab: 'Content' });
      },
      acceptCatalog(gameId, catalog, record) {
        const { snapshot, refresh } = get();
        if (!acceptsGame(gameId) || !snapshot?.selected) return;
        window.history.replaceState(null, '', recordHref(gameId, { kind: 'content', contentId: record.id }));
        set({ snapshot: { ...snapshot, selected: { ...snapshot.selected, catalog } }, refresh: refresh + 1,
          contentId: record.id, contentKind: record.kind, tab: 'Content' });
      },
      chooseScene(gameId, sceneId, { hotspot, variant, openCanvas, reference, inspect } = {}) {
        if (!acceptsGame(gameId)) return;
        const current = get();
        const variantId = variant === undefined && current.target?.sceneId === sceneId ? current.variantId : variant ?? undefined;
        const target = hotspot ? { kind: 'hotspot', sceneId, hotspotId: hotspot } as const
          : { kind: 'scene', sceneId } as const;
        const url = new URL(recordHref(gameId, target), window.location.href);
        if (variantId) url.searchParams.set('variant', variantId);
        window.history.replaceState(null, '', url);
        set({
          target,
          variantId,
          reference: reference === undefined ? undefined : { sceneId, index: reference },
          tab: openCanvas ? 'Scenes' : current.sceneView,
          ...(openCanvas && { sceneView: 'Scenes' }),
          ...(inspect && current.toolTab === 'inspector' && { toolsOpen: true }),
        });
      },
      showProject: () => set({ tab: 'Project', settingsOpen: false }),
      showScenes() {
        const { snapshot, target, reference, sceneView, actions } = get();
        const game = snapshot?.selected;
        const scene = game?.scenes?.find(({ id }) => id === target?.sceneId) ?? game?.scenes?.[0];
        if (game && scene) actions.chooseScene(game.id, scene.id, {
          hotspot: target?.kind === 'hotspot' && target.sceneId === scene.id ? target.hotspotId : undefined,
          ...(reference?.sceneId === scene.id && { reference: reference.index }),
        });
        set({ tab: sceneView, settingsOpen: false });
      },
      showGameContent() {
        const { snapshot, contentId, contentKind, actions } = get();
        const game = snapshot?.selected;
        if (game) {
          const record = game.catalog?.find(({ id }) => id === contentId);
          if (record) actions.chooseContent(game.id, record);
          else actions.showContentKind(game.id, contentKind);
        }
        set({ tab: 'Content', settingsOpen: false });
      },
      showAssets() {
        const { snapshot, assetSelection, actions } = get();
        const game = snapshot?.selected;
        if (game?.assets?.some(({ id }) => id === assetSelection?.id) && assetSelection) {
          actions.chooseAsset(game.id, assetSelection);
        } else if (game?.assets?.[0]) {
          actions.chooseAsset(game.id, { id: game.assets[0].id });
        } else if (game) {
          window.history.replaceState(null, '', '?' + new URLSearchParams({ game: game.id }));
        }
        set({ tab: 'Assets', settingsOpen: false });
      },
      showSceneView: (sceneView) => set({ tab: sceneView, sceneView, settingsOpen: false }),
      showProjectSection: (projectSection, closeNavigation) => set({
        projectSection, ...(closeNavigation && { navigationOpen: false }),
      }),
      toggleSettings: () => set(({ settingsOpen }) => ({ settingsOpen: !settingsOpen })),
      showTool: (toolTab) => set({ toolTab, toolsOpen: true }),
      revealInspector: () => {
        if (get().toolTab === 'inspector') set({ toolsOpen: true });
      },
      prepareDrawing: (toolsOpen) => set(({ toolTab }) => ({
        tab: 'Scenes', sceneView: 'Scenes', ...(toolTab === 'inspector' && { toolsOpen }),
      })),
      setSidebarLayout(sidebarsOverlay) {
        const { sidebarsOverlay: current, navigationOpen, toolsOpen } = get();
        if (sidebarsOverlay === current) return;
        if (sidebarsOverlay) dockedSidebars = { navigationOpen, toolsOpen };
        set({ sidebarsOverlay, ...(sidebarsOverlay ? { navigationOpen: false, toolsOpen: false } : dockedSidebars) });
      },
      toggleNavigation: () => set(({ navigationOpen }) => ({ navigationOpen: !navigationOpen })),
      resizeNavigation: (width) => set({ navigationWidth: clampNavigationWidth(width) }),
      resizeTools(width) {
        set({ toolsWidth: width });
        try { localStorage.setItem(toolsWidthKey, String(width)); } catch {
          // The width stays available while Studio is open.
        }
      },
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
            ? { target: scene, variantId: undefined, reference: undefined, tab: 'Scenes', sceneView: 'Scenes',
              ...(get().toolTab === 'inspector' && { toolsOpen: true }) }
            : { assetSelection: { id: record.id }, tab: 'Assets' }),
          ...(askCodex && authoringDraft(gameId, record.kind, record.id)),
        });
      },
      draftAuthoring(gameId, kind, id) {
        if (!acceptsGame(gameId)) return;
        set(authoringDraft(gameId, kind, id));
      },
      draftConnection(gameId, sourceId, targetId) {
        if (!acceptsGame(gameId)) return;
        const text = `Help connect scene "${sourceId}" to "${targetId}" in games/${gameId}. Review the existing hotspots, interactions, and game rules. Confirm with me what should trigger the transition before editing it.`;
        set({ chatDraft: { text }, toolTab: 'codex', toolsOpen: true });
      },
      acceptRemoval(gameId, removal, result) {
        const { snapshot, refresh, target, variantId, assetSelection, contentId } = get();
        if (!acceptsGame(gameId) || !snapshot?.selected) return;
        set({ snapshot: { ...snapshot, selected: { ...snapshot.selected, ...result } }, refresh: refresh + 1 });
        if (removal.kind === 'scene' && target?.sceneId === removal.id) {
          set({ target: null, variantId: undefined, reference: undefined });
        } else if (removal.kind === 'hotspot' && target?.kind === 'hotspot' && target.sceneId === removal.sceneId && target.hotspotId === removal.id) {
          get().actions.chooseScene(gameId, removal.sceneId);
          return;
        } else if (removal.kind === 'variant' && target?.sceneId === removal.sceneId && variantId === removal.id) {
          get().actions.chooseScene(gameId, removal.sceneId, { variant: null });
          return;
        } else if (removal.kind === 'asset' && assetSelection?.id === removal.id) {
          set({ assetSelection: undefined });
        } else if (removal.kind === 'content' && contentId === removal.id) {
          set({ contentId: undefined });
        } else return;
        window.history.replaceState(null, '', '?' + new URLSearchParams({ game: gameId }));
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
