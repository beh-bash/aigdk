import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { contentReferences } from '@aigdk/devkit/content-diagnostics';
import type { ContentRecord, RecordLink } from '@aigdk/schemas';
import { createRoot } from 'react-dom/client';
import { useShallow } from 'zustand/react/shallow';
import { Tabs } from '@base-ui/react/tabs';
import { Tooltip } from '@base-ui/react/tooltip';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { ArrowLeft, BookOpen, Box, ChevronRight, ExternalLink, FolderOpen, GitFork, Image, LayoutPanelLeft, MediaLibrary, MessageSquare, Palette, PanelLeft, PanelRight, Play, Plus, Settings, SlidersHorizontal, Sparkles, Square, Trash2 } from './studio-icons.tsx';
import { AssetImport } from './asset-import.tsx';
import type { GameInspection, NumberedScenePoint, StudioWorkspace } from './contracts.ts';
import { AppearanceEffects, AppearanceSettings } from './appearance.tsx';
import { AssetNavigator, assetTitle, type AssetSelection } from './asset-navigator.tsx';
import { Button, buttonVariants } from './button.tsx';
import { CanvasViewport, useCanvasZoom } from './canvas-viewport.tsx';
import { SelectField } from './select.tsx';
import { ContentWorkspace } from './content-workspace.tsx';
import { ContentCollection } from './content-collection.tsx';
import { ContentNavigator } from './content-navigator.tsx';
import { contentLabels, contentSingular } from './content-kinds.ts';
import { HotspotEditor, sceneArtwork } from './hotspot-editor.tsx';
import { IconButton } from './icon-button.tsx';
import { SidebarResizer } from './sidebar-resizer.tsx';
import type { FlowCamera, FlowLayoutEntry, SceneGraphHandle } from './scene-graph.tsx';
import { bundleSceneRoutes, readSceneRoutes, type SceneRoute, type SceneRouteBundle } from './scene-flow-layout.ts';
import { SceneRouteInspection, SceneRouteList } from './scene-route-inspection.tsx';
import { SceneConnectionDraft, type SceneConnection } from './scene-connection-draft.tsx';
import { SceneInspector } from './scene-inspector.tsx';
import { SceneNavigator, type ScenePart } from './scene-navigator.tsx';
import { SidebarSearch } from './sidebar-search.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { AttachFile, CreateRecord, type Creation, type UploadResult } from './record-creation.tsx';
import { RecordRemovalDialog, type RemovalRequest } from './record-removal-dialog.tsx';
import { RecordReferences } from './record-references.tsx';
import { RecordContextMenu } from './record-context-menu.tsx';
import { StudioChat } from './studio-chat.tsx';
import { ProjectNavigator, ProjectWorkspace } from './project-workspace.tsx';
import { ProjectsDialog } from './projects-dialog.tsx';
import { Badge, ErrorAlert, FlowLoading, Spinner } from './studio-feedback.tsx';
import { studioPost } from './studio-api.ts';
import { projectSections, sidebarOverlayQuery, useStudio } from './studio-store.ts';
import { ViewportControls } from './viewport-controls.tsx';
import { studioTitle, studioVersion } from '../studio-info.ts';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource-variable/geist';
import './styles.css';

const workspaceViews = ['Scenes', 'Game Content', 'Assets'] as const;
const viewIcons = { Scenes: LayoutPanelLeft, 'Game Content': BookOpen, Assets: MediaLibrary };
const sceneViews = [
  { value: 'Scenes', label: 'Canvas', Icon: Image },
  { value: 'Flow', label: 'Flow', Icon: GitFork },
] as const;
const sidebarToggleClass = 'aria-expanded:bg-transparent aria-expanded:hover:bg-muted';
const loadSceneGraph = () => import('./scene-graph.tsx');
const SceneGraph = lazy(() => loadSceneGraph().then(({ SceneGraph }) => ({ default: SceneGraph })));
type Asset = NonNullable<GameInspection['assets']>[number];
type Scene = NonNullable<GameInspection['scenes']>[number];

function hotspotSubject(scene: Scene, hotspotId: string): ScenePart {
  const hotspot = scene.hotspots.find(({ id }) => id === hotspotId);
  const prop = scene.props.find(({ id }) => id === hotspot?.propId);
  return prop ? { kind: 'prop', id: prop.id, label: prop.label }
    : { kind: 'hotspot', id: hotspotId, label: hotspot?.label ?? hotspotId };
}

function Studio() {
  const {
    requested, snapshot, error, target, variantId, contentId, contentKind, assetSelection, tab: requestedTab, settingsOpen, toolsOpen, navigationOpen, navigationWidth,
    toolTab, creation, chatDraft, reference, playError, refresh, projectSection, sidebarsOverlay, toolsWidth, actions,
  } = useStudio(useShallow((state) => ({
    requested: state.requested, snapshot: state.snapshot, error: state.error,
    target: state.target, variantId: state.variantId, contentId: state.contentId, contentKind: state.contentKind,
    assetSelection: state.assetSelection, tab: state.tab, settingsOpen: state.settingsOpen,
    toolsOpen: state.toolsOpen, navigationOpen: state.navigationOpen, navigationWidth: state.navigationWidth, toolTab: state.toolTab,
    creation: state.creation, chatDraft: state.chatDraft,
    reference: state.reference, playError: state.playError, refresh: state.refresh, projectSection: state.projectSection,
    sidebarsOverlay: state.sidebarsOverlay, actions: state.actions,
    toolsWidth: state.toolsWidth,
  })));
  const [inspectorTarget, setInspectorTarget] = useState<HTMLDivElement | null>(null);
  const studioElement = useRef<HTMLElement>(null);
  const [chatPointMode, setChatPointMode] = useState(false);
  const [chatPoint, setChatPoint] = useState<{ sceneId: string; variantId?: string; x: number; y: number } | null>(null);
  const [chatScenePoints, setChatScenePoints] = useState<NumberedScenePoint[]>([]);
  const [flowCameras] = useState(() => new Map<string, FlowCamera>());
  const [flowLayouts] = useState(() => new Map<string, FlowLayoutEntry>());
  const [flowRoute, setFlowRoute] = useState<{ gameId: string; bundleId: string; routeId?: string; sceneId: string | undefined }>();
  const [flowConnection, setFlowConnection] = useState<{ gameId: string; connection: SceneConnection }>();
  const [removal, setRemoval] = useState<{ gameId: string; request: RemovalRequest }>();
  const [entranceFocus, setEntranceFocus] = useState<{ gameId: string; sceneId: string; entranceId: string }>();
  const [placedFocus, setPlacedFocus] = useState<{ gameId: string; sceneId: string; part: ScenePart }>();
  const [sceneFocus, setSceneFocus] = useState<{ gameId: string; sceneId: string }>();
  const [contentOrigin, setContentOrigin] = useState<{ gameId: string; contentId: string; sceneId: string; hotspot?: string | undefined; variant?: string | undefined }>();
  const [newContent, setNewContent] = useState<{ gameId: string; kind: ContentRecord['kind']; request: number }>();
  const [collectionSearch, setCollectionSearch] = useState<Record<string, string>>({});
  const sceneGraph = useRef<SceneGraphHandle>(null);

  useLayoutEffect(() => {
    const media = window.matchMedia(sidebarOverlayQuery);
    const sync = () => actions.setSidebarLayout(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [actions]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function readWorkspace() {
      try {
        const query = new URLSearchParams({ game: requested });
        const response = await fetch(`/api/studio/workspace?${query}`, { signal: controller.signal });
        const data = await response.json() as StudioWorkspace & { error?: string };
        if (!response.ok) throw new Error(data.error ?? 'Could not read the workspace.');
        if (!controller.signal.aborted) actions.receiveWorkspace(requested, refresh, data);
      } catch (error) {
        if (!controller.signal.aborted) actions.failWorkspace(requested, refresh, error instanceof Error ? error.message : 'Studio is unavailable.');
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(readWorkspace, 3000);
      }
    }

    void readWorkspace();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [requested, refresh, actions]);

  const selected = snapshot?.selected;
  const pickerValue = snapshot?.games.some((game) => game.id === requested) ? requested : selected?.id ?? '';
  const game = pickerValue === selected?.id ? selected : null;
  const tab = game ? requestedTab : 'Project';
  const pickingPoint = sidebarsOverlay && chatPointMode;
  const toolsVisible = !!game && toolsOpen && !settingsOpen && !pickingPoint;
  const navigationVisible = navigationOpen && !(sidebarsOverlay && (toolsVisible || pickingPoint));
  const sidebarOverlayOpen = sidebarsOverlay && (navigationVisible || toolsVisible);
  const chatActive = toolTab === 'codex' && toolsOpen && !settingsOpen;
  useEffect(() => { if (!chatActive) setChatPointMode(false); }, [chatActive]);
  const hasScenes = !!game?.scenes;
  useEffect(() => {
    // Start loading once a project can open Flow. Lazy still owns rendering and errors.
    if (hasScenes) void loadSceneGraph().catch(() => undefined);
  }, [hasScenes]);
  const content = game?.catalog?.find(({ id }) => id === contentId);
  const catalogView = tab === 'Content';
  const references = useMemo(() => contentReferences(game?.catalog ?? [], game?.scenes ?? null), [game?.catalog, game?.scenes]);
  const sceneTools = tab === 'Scenes' || tab === 'Flow';
  const sidebarView = sceneTools ? 'Scenes' : catalogView ? 'Game Content' : tab;
  const gameAssets = game?.assets;
  const gameScenes = game?.scenes;
  const asset = (assetSelection && game?.assets?.find(({ id }) => id === assetSelection.id))
    ?? game?.assets?.[0];
  const chosenAssetPath = assetSelection?.path;
  const assetPath = chosenAssetPath && (asset?.runtime === chosenAssetPath || asset?.sourceFiles.includes(chosenAssetPath))
    ? chosenAssetPath : undefined;
  const scene = game?.scenes?.find(({ id }) => id === target?.sceneId) ?? game?.scenes?.[0];
  const sceneVariant = scene?.id === target?.sceneId ? scene?.variants?.find(({ id }) => id === variantId) : undefined;
  const inspectingScene = !!sceneFocus && sceneFocus.gameId === game?.id && sceneFocus.sceneId === scene?.id;
  const inspectedVariant = inspectingScene ? undefined : sceneVariant;
  useEffect(() => { setChatPointMode(false); setChatPoint(null); }, [game?.id, tab, scene?.id, sceneVariant?.id]);
  const canMarkPoint = tab === 'Scenes' && !!game && !!scene && !!sceneArtwork(game, scene, sceneVariant);
  const scenePoints = chatActive && tab === 'Scenes'
    ? chatScenePoints.filter((point) => point.sceneId === scene?.id && point.variantId === sceneVariant?.id) : [];
  const hotspotId = target?.kind === 'hotspot' && scene?.id === target.sceneId ? target.hotspotId : undefined;
  const inspectedHotspot = scene?.hotspots.find(({ id }) => id === hotspotId);
  const hotspotLabel = inspectedHotspot?.label;
  const entrance = entranceFocus && entranceFocus.gameId === game?.id && entranceFocus.sceneId === scene?.id
    ? scene.entrances.find(({ id }) => id === entranceFocus.entranceId) : undefined;
  const currentEntranceId = entrance?.id;
  const placedSelection = placedFocus && placedFocus.gameId === game?.id && placedFocus.sceneId === scene?.id ? placedFocus.part : undefined;
  const placedPart = useMemo(() => {
    if (!scene || !placedSelection) return;
    const prop = placedSelection.kind === 'prop' ? scene.props.find(({ id }) => id === placedSelection.id) : undefined;
    const actor = placedSelection.kind === 'actor' ? scene.actors?.find(({ id }) => id === placedSelection.id) : undefined;
    const record = prop ?? actor;
    if (record) return { ...placedSelection, label: record.label, assetId: record.assetId, contentId: prop?.itemId ?? actor?.actorId };
  }, [scene, placedSelection]);
  const placedContent = placedPart?.contentId ? game?.catalog?.find(({ id }) => id === placedPart.contentId) : undefined;
  const placedAssetId = placedPart?.assetId ?? placedContent?.variants[0]?.assetId;
  const placedArtwork = placedAssetId ? game?.assets?.find(({ id, kind }) => id === placedAssetId && kind === 'image') : undefined;
  const selectedPart: ScenePart | undefined = placedPart ?? (hotspotId ? { kind: 'hotspot', id: hotspotId, label: hotspotLabel ?? hotspotId }
    : entrance ? { kind: 'entrance', id: entrance.id, label: entrance.label }
    : reference && reference.sceneId === scene?.id ? { kind: 'reference', id: '', label: '', index: reference.index }
    : undefined);
  const routeBundles = useMemo(() => gameScenes
    ? bundleSceneRoutes(readSceneRoutes(gameScenes, game?.catalog ?? null), game?.game?.startSceneId) : [],
  [gameScenes, game?.catalog, game?.game?.startSceneId]);
  const explicitBundle = flowRoute && flowRoute.gameId === game?.id && flowRoute.sceneId === scene?.id
    ? routeBundles.find(({ id }) => id === flowRoute.bundleId) : undefined;
  const partRoutes = useMemo(() => {
    const partHotspots = hotspotId ? [hotspotId] : placedPart?.kind === 'prop'
      ? scene?.hotspots.filter((entry) => entry.propId === placedPart.id).map(({ id }) => id) ?? [] : [];
    return routeBundles.flatMap((bundle) => bundle.routes.filter((route) => route.source === scene?.id &&
      (route.kind === 'entrance' ? route.recordId === currentEntranceId : partHotspots.includes(route.recordId)))
      .map((route) => ({ route, bundle })));
  }, [routeBundles, scene, hotspotId, placedPart, currentEntranceId]);
  const partBundleIds = useMemo(() => new Set(partRoutes.map(({ bundle }) => bundle.id)), [partRoutes]);
  const onlyRoute = partRoutes.length === 1 ? partRoutes[0] : undefined;
  const savedFlowBundle = explicitBundle ?? onlyRoute?.bundle;
  const currentFlowBundle = tab === 'Flow' ? savedFlowBundle : undefined;
  const currentFlowRoute = currentFlowBundle && (explicitBundle
    ? explicitBundle.routes.find(({ id }) => id === flowRoute?.routeId) : onlyRoute?.route);
  const savedConnection = flowConnection?.gameId === game?.id &&
    game?.scenes?.some(({ id }) => id === flowConnection?.connection.source) &&
    game.scenes.some(({ id }) => id === flowConnection?.connection.target) ? flowConnection?.connection : undefined;
  const currentConnection = tab === 'Flow' ? savedConnection : undefined;
  const flowGameId = game?.id;
  const flowSceneId = scene?.id;
  const previewFlowScene = useCallback((record: NonNullable<GameInspection['scenes']>[number]) => {
    if (!game) return;
    const artwork = sceneArtwork(game, record, record.id === flowSceneId ? sceneVariant : undefined);
    return artwork ? assetPreviewUrl(game.id, artwork.id, refresh, undefined) : undefined;
  }, [game, flowSceneId, sceneVariant, refresh]);
  const selectScenePart = useCallback((record: Scene, part?: ScenePart, clickedHotspot?: string, center = false) => {
    if (!flowGameId) return;
    setFlowRoute(undefined);
    setFlowConnection(undefined);
    setSceneFocus(part ? undefined : { gameId: flowGameId, sceneId: record.id });
    setEntranceFocus(part?.kind === 'entrance' ? { gameId: flowGameId, sceneId: record.id, entranceId: part.id } : undefined);
    setPlacedFocus(part?.kind === 'actor' || part?.kind === 'prop' ? { gameId: flowGameId, sceneId: record.id, part } : undefined);
    let hotspot = clickedHotspot ?? (part?.kind === 'hotspot' ? part.id : undefined);
    if (!hotspot && part?.kind === 'prop') {
      const hotspots = record.hotspots.filter(({ propId }) => propId === part.id);
      if (hotspots.length === 1) hotspot = hotspots[0]?.id;
    }
    actions.chooseScene(flowGameId, record.id, { hotspot,
      ...(part?.kind === 'reference' && { reference: part.index }), inspect: !!part });
    if (center && tab === 'Flow') sceneGraph.current?.centerScene(record.id);
  }, [actions, flowGameId, tab]);

  const inspectExactRoute = useCallback((route: SceneRoute, bundle: SceneRouteBundle) => {
    const source = gameScenes?.find(({ id }) => id === route.source);
    if (!flowGameId || !source) return;
    selectScenePart(source, { kind: route.kind, id: route.recordId, label: route.label });
    setFlowRoute({ gameId: flowGameId, bundleId: bundle.id, routeId: route.id, sceneId: source.id });
  }, [flowGameId, gameScenes, selectScenePart]);

  const inspectFlowBundle = useCallback((bundle: SceneRouteBundle) => {
    if (!flowGameId) return;
    const only = bundle.routes.length === 1 ? bundle.routes[0] : undefined;
    if (only) {
      inspectExactRoute(only, bundle);
      return;
    }
    setFlowConnection(undefined);
    setFlowRoute({ gameId: flowGameId, bundleId: bundle.id, sceneId: flowSceneId });
    actions.revealInspector();
  }, [actions, flowGameId, flowSceneId, inspectExactRoute]);
  const explorerConnection = currentFlowBundle && !currentFlowRoute ? currentFlowBundle : undefined;
  const projectTitle = game?.title ?? snapshot?.games.find(({ id }) => id === pickerValue)?.title;
  const breadcrumbs = settingsOpen ? ['Settings', 'Appearance'] : projectTitle
    ? [projectTitle, sceneTools ? 'Scenes' : catalogView ? contentLabels[contentKind] : tab] : [studioTitle, 'Project'];
  if (!settingsOpen && projectTitle && tab === 'Project') breadcrumbs.push(projectSections[projectSection]);
  if (!settingsOpen && currentFlowRoute) breadcrumbs.push(currentFlowRoute.label);
  else if (!settingsOpen && currentFlowBundle && game) {
    const title = (id: string) => game.scenes?.find((scene) => scene.id === id)?.title ?? id;
    breadcrumbs.push(title(currentFlowBundle.source) + (currentFlowBundle.twoWay ? ' ↔ ' : ' → ') + title(currentFlowBundle.target));
  }
  else if (!settingsOpen && sceneTools && scene) {
    breadcrumbs.push(scene.title);
    if (sceneVariant) breadcrumbs.push(sceneVariant.label);
    const partLabel = placedPart?.label ?? entrance?.label ?? hotspotLabel;
    if (partLabel) breadcrumbs.push(partLabel);
  }
  if (!settingsOpen && tab === 'Assets' && asset) breadcrumbs.push(assetTitle(asset));
  if (!settingsOpen && catalogView && content) breadcrumbs.push(content.title);
  const assetOnCanvas = tab === 'Assets' && asset?.kind === 'image' && assetHasMedia(asset);
  const imagePreview = game && asset && assetOnCanvas ? assetPreviewUrl(game.id, asset.id, refresh, assetPath) : undefined;

  function chooseAsset(selection: AssetSelection) {
    if (game) actions.chooseAsset(game.id, selection);
  }

  function chooseContent(record: ContentRecord) {
    if (!game) return;
    setNewContent(undefined);
    setContentOrigin(sceneTools && scene ? {
      gameId: game.id, contentId: record.id, sceneId: scene.id, hotspot: hotspotId, variant: sceneVariant?.id,
    } : undefined);
    actions.chooseContent(game.id, record);
  }

  function browseContent(kind: ContentRecord['kind']) {
    if (!game) return;
    setNewContent(undefined);
    setContentOrigin(undefined);
    actions.showContentKind(game.id, kind);
  }

  function createContent(kind: ContentRecord['kind']) {
    if (!game) return;
    setContentOrigin(undefined);
    setNewContent((current) => ({ gameId: game.id, kind, request: (current?.request ?? 0) + 1 }));
    actions.showContentKind(game.id, kind);
  }

  function openReference(link: RecordLink) {
    if (!game) return;
    if (link.kind === 'asset') chooseAsset({ id: link.assetId });
    else if (link.kind === 'content') {
      const record = game.catalog?.find(({ id }) => id === link.contentId);
      if (record) chooseContent(record);
    } else {
      const record = gameScenes?.find(({ id }) => id === link.sceneId);
      if (record) selectScenePart(record, link.kind === 'hotspot' ? hotspotSubject(record, link.hotspotId) : undefined,
        link.kind === 'hotspot' ? link.hotspotId : undefined, true);
    }
  }

  const returnToScene = contentOrigin && contentOrigin.gameId === game?.id && contentOrigin.contentId === contentId ? contentOrigin : undefined;
  const creatingContent = newContent && newContent.gameId === game?.id && newContent.kind === contentKind && contentId === undefined
    ? newContent.request : undefined;
  const collectionKey = game ? game.id + '/' + contentKind : '';

  function completeCreation(record: Creation, askCodex: boolean) {
    if (game) actions.completeCreation(game.id, record, askCodex);
  }

  function requestRemoval(record: RemovalRequest['record'], title: string) {
    if (game) setRemoval({ gameId: game.id, request: { record, title } });
  }

  function removeAsset(id: string) {
    const record = game?.assets?.find((asset) => asset.id === id);
    if (record) requestRemoval({ kind: 'asset', id }, assetTitle(record));
  }

  const assetDetails = game && tab === 'Assets' && <Assets game={game} refresh={refresh} asset={asset} path={assetPath}
    choose={chooseAsset} remove={removeAsset}
    deliverySaved={(assets) => actions.acceptAssets(game.id, { assets })}
    askCodex={(id) => actions.draftAuthoring(game.id, 'asset', id)} uploaded={(result) => {
      actions.acceptAssets(game.id, result);
      chooseAsset({ id: result.asset.id });
    }} />;

  function dismissSidebarOverlay() {
    if (toolsVisible && sidebarsOverlay) actions.toggleTools();
    if (navigationOpen && sidebarsOverlay) actions.toggleNavigation();
    document.getElementById(toolsVisible ? 'studio-tools-toggle' : 'studio-navigation-toggle')?.focus();
  }

  function finishMarkingPoints() {
    setChatPointMode(false);
    requestAnimationFrame(() => document.getElementById('studio-mark-points')?.focus({ preventScroll: true }));
  }

  function toggleSidebar(side: 'navigation' | 'tools') {
    if (pickingPoint) {
      setChatPointMode(false);
      if (side === 'tools') return;
    }
    if (side === 'navigation') {
      if (sidebarsOverlay && (toolsVisible || pickingPoint)) {
        actions.toggleTools();
        if (!navigationOpen) actions.toggleNavigation();
      } else actions.toggleNavigation();
    } else {
      if (sidebarsOverlay && navigationOpen) actions.toggleNavigation();
      actions.toggleTools();
    }
  }

  return (
    <main ref={studioElement} aria-label="Studio" className="studio studio-layout" onDragStart={(event) => {
      if (!(event.target instanceof HTMLElement && event.target.hasAttribute('data-scene-drag'))) event.preventDefault();
    }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || (!sidebarOverlayOpen && !chatPointMode) ||
          !(event.target instanceof Node && event.currentTarget.contains(event.target))) return;
        event.preventDefault();
        if (chatPointMode) finishMarkingPoints();
        else dismissSidebarOverlay();
      }}
      data-has-tools={!!game} data-tools-open={toolsVisible} data-navigation-open={navigationVisible}
      data-marking-points={chatPointMode || undefined}
      style={{
        '--navigation-width': navigationWidth === undefined ? undefined : `${navigationWidth}px`,
        '--tools-preferred-width': toolsWidth === undefined ? undefined : `${toolsWidth}px`,
      } as CSSProperties}>
      <AppearanceEffects />
      {game && removal?.gameId === game.id && <RecordRemovalDialog gameId={game.id} request={removal.request}
        close={() => setRemoval(undefined)} removed={(result) => {
          actions.acceptRemoval(game.id, removal.request.record, result);
          if (removal.request.record.kind === 'route') setFlowRoute((current) => current && {
            gameId: current.gameId, bundleId: current.bundleId, sceneId: current.sceneId,
          });
          if (removal.request.record.kind === 'scene') setFlowRoute(undefined);
          setRemoval(undefined);
        }} />}
      {game && creation && <CreateRecord kind={creation} gameId={game.id} scenes={game.scenes ?? undefined} assetKind={tab === 'Assets' && asset?.kind === 'audio' ? 'audio' : 'image'}
        close={() => actions.setCreation(undefined)} created={completeCreation} />}

        <Tabs.Root className="workspace-navigation" value={settingsOpen ? 'Settings' : sidebarView} orientation="vertical" inert={chatPointMode}
          onValueChange={(value) => {
            if (!game) return;
            if (value === 'Scenes') actions.showScenes();
            else if (value === 'Game Content') actions.showGameContent();
            else if (value === 'Assets') actions.showAssets();
          }}>
          <div className="workspace-rail">
            <ScrollArea className="rail-scroll" horizontal={false}>
              <div className="rail-group rail-toggle">
                <IconButton id="studio-navigation-toggle" label="Toggle workspace sidebar" side="right" className={sidebarToggleClass} aria-controls="workspace-sidebar"
                  aria-expanded={navigationVisible} onClick={() => toggleSidebar('navigation')}>
                  <PanelLeft aria-hidden="true" />
                </IconButton>
              </div>
              <div className="rail-group rail-project">
                <IconButton label="Project" side="right" aria-current={!settingsOpen && tab === 'Project' ? 'page' : undefined}
                  data-active={(!settingsOpen && tab === 'Project') || undefined} onClick={() => {
                    actions.showProject();
                    if (!navigationVisible) toggleSidebar('navigation');
                  }}>
                  <Box aria-hidden="true" />
                </IconButton>
              </div>
              <Tabs.List className="rail-group rail-views" aria-label="Studio views">
                {workspaceViews.map((view) => {
                  const Icon = viewIcons[view];
                  return <Tooltip.Root key={view}>
                    <Tooltip.Trigger render={<Tabs.Tab value={view} aria-label={view} disabled={!game} />}>
                      <Icon aria-hidden="true" size={17} />
                    </Tooltip.Trigger>
                    <RailTooltip>{view}</RailTooltip>
                  </Tooltip.Root>;
                })}
              </Tabs.List>
              <div className="rail-group rail-playtest" role="group" aria-label="Playtest controls">
                <PlaytestControl gameId={game?.id} />
              </div>
            </ScrollArea>
            <div className="rail-group rail-settings">
              <IconButton label="Settings" side="right" aria-pressed={settingsOpen} data-active={settingsOpen || undefined} onClick={actions.toggleSettings}>
                <Settings aria-hidden="true" />
              </IconButton>
            </div>
          </div>
          <aside id="workspace-sidebar" className="workspace-sidebar" aria-label="Workspace sidebar" hidden={!navigationVisible}>
          <div className="workspace-sidebar-header">
            <span className="truncate">{studioTitle}</span>
            <span className="shrink-0 text-muted-foreground">v{studioVersion}</span>
          </div>
          <header className="workspace-sidebar-header">
            <h2>{settingsOpen ? 'Settings' : sidebarView}</h2>
            <ProjectsDialog activeId={pickerValue} {...(!settingsOpen && tab === 'Project' && {
              trigger: <IconButton label={game ? 'Switch project' : 'Open project picker'} side="bottom" size="icon-sm"><FolderOpen aria-hidden="true" /></IconButton>,
            })} />
            {!settingsOpen && sceneTools && game?.scenes && <IconButton label="Add scene" side="bottom" size="icon-sm"
              onClick={() => actions.setCreation('scene')}><Plus aria-hidden="true" /></IconButton>}
            {!settingsOpen && catalogView && game?.catalog && <IconButton label={'New ' + contentSingular[contentKind]} side="bottom" size="icon-sm"
              onClick={() => createContent(contentKind)}><Plus aria-hidden="true" /></IconButton>}
            {!settingsOpen && tab === 'Assets' && game?.assets && <div className="flex shrink-0 items-center gap-1">
              <AssetImport key={game.id} projectId={game.id} assets={game.assets}
                accepted={(result) => actions.acceptAssets(game.id, result)} select={(id) => chooseAsset({ id })} />
              <IconButton label="Generate with Codex" side="bottom" size="icon-sm" onClick={() => actions.setCreation('asset')}>
                <Sparkles aria-hidden="true" />
              </IconButton>
            </div>}
          </header>
          {(settingsOpen || tab === 'Project') && <ScrollArea className="sidebar-scroll" horizontal={false}
            viewport={{ 'aria-label': settingsOpen ? 'Settings navigation' : 'Project navigation' }}>
          {settingsOpen ? <nav className="sidebar-navigator" aria-label="Settings sections">
            <div aria-current="page" className="sidebar-row"><Palette aria-hidden="true" /><span className="sidebar-label">Appearance</span></div>
          </nav> : game && <ProjectNavigator selected={projectSection}
            onSelect={(section) => actions.showProjectSection(section, sidebarsOverlay)} />}
          </ScrollArea>}
          <Tabs.Panel value="Game Content" className="sidebar-view" keepMounted>{game && <SidebarSearch key={game.id} label="Search game content">
            {(query) => <ContentNavigator catalog={game.catalog} activeKind={contentKind} selected={contentId} query={query}
              pick={chooseContent} browse={browseContent} remove={(record) => requestRemoval({ kind: 'content', id: record.id }, record.title)} />}
          </SidebarSearch>}</Tabs.Panel>
          <Tabs.Panel value="Assets" className="sidebar-view" keepMounted>{game && gameAssets && <SidebarSearch key={game.id} label="Search assets">
            {(query) => <AssetNavigator assets={gameAssets} selected={asset ? { id: asset.id, path: assetPath } : undefined}
              choose={chooseAsset} remove={removeAsset} query={query} />}
          </SidebarSearch>}</Tabs.Panel>
          <Tabs.Panel value="Scenes" className="sidebar-view" keepMounted>{game && gameScenes && <SidebarSearch key={game.id} label="Search scenes">
            {(query) => <SceneNavigator gameId={game.id} scenes={gameScenes} selected={explorerConnection ? undefined : scene?.id}
              connection={explorerConnection}
              selectedPart={selectedPart} query={query} inspectScene={inspectingScene}
              onSave={(scenes) => actions.acceptScenes(game.id, scenes)}
              remove={(record, variant) => variant
                ? requestRemoval({ kind: 'variant', id: variant.id, sceneId: record.id }, variant.label)
                : requestRemoval({ kind: 'scene', id: record.id }, record.title)}
              selectedVariant={sceneVariant?.id} onSelect={(id, variant) => {
                setFlowRoute(undefined);
                setFlowConnection(undefined);
                setEntranceFocus(undefined);
                setPlacedFocus(undefined);
                setSceneFocus(undefined);
                actions.chooseScene(game.id, id, { ...(variant !== undefined && { variant }) });
                if (tab === 'Flow') sceneGraph.current?.centerScene(id);
              }} onPart={(id, part) => {
                const record = gameScenes.find((entry) => entry.id === id);
                if (record) selectScenePart(record, part, undefined, true);
              }} />}
          </SidebarSearch>}</Tabs.Panel>
          </aside>
        </Tabs.Root>
      {navigationVisible && !sidebarsOverlay && !chatPointMode && <SidebarResizer side="navigation" />}
      {toolsVisible && !sidebarsOverlay && !chatPointMode && <SidebarResizer side="tools" />}
      {sidebarOverlayOpen && <button type="button" className="studio-sidebar-backdrop" aria-label="Close sidebar"
        tabIndex={-1} onClick={dismissSidebarOverlay} />}

      <div className="workspace-center">
        <header className="workspace-bar" inert={chatPointMode}>
          <nav aria-label="Breadcrumb">
            <ol className="workspace-breadcrumb">
              {breadcrumbs.map((label, index) => <li key={index}>
                {index > 0 && <ChevronRight aria-hidden="true" />}
                {index === 0 && !settingsOpen && game && tab !== 'Project'
                  ? <Button variant="ghost" size="xs" title={label} onClick={actions.showProject}>{label}</Button>
                  : <span title={label} aria-current={index === breadcrumbs.length - 1 ? 'page' : undefined}>{label}</span>}
              </li>)}
            </ol>
          </nav>
          <div className="flex shrink-0 items-center gap-1">
            {game && !settingsOpen && <>
              <IconButton id="studio-tools-toggle" label="Toggle Inspector and Codex panel" className={sidebarToggleClass} aria-controls="studio-tools"
                side="bottom" aria-expanded={toolsVisible} onClick={() => toggleSidebar('tools')}><PanelRight aria-hidden="true" /></IconButton>
            </>}
          </div>
        </header>
      {settingsOpen && <section className="workspace settings-workspace" aria-label="Settings" inert={sidebarOverlayOpen}>
        <AppearanceSettings />
      </section>}
      <section className="workspace" aria-label="Workspace" data-view={tab}
        hidden={settingsOpen} inert={sidebarOverlayOpen}>
        {(error || playError) && <div className="grid gap-2 px-2 pt-2" inert={chatPointMode}>
          {error && <ErrorAlert><div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button variant="outline" size="xs" onClick={actions.refreshWorkspace}>Retry</Button>
          </div></ErrorAlert>}
          {playError && <ErrorAlert>{playError}</ErrorAlert>}
        </div>}
        {snapshot && !selected && (
          <section className="view" aria-label="Project" data-view="Project">
            <ScrollArea className="view-scroll" horizontal={false}>
              <div className="view-scroll-content">
                <header className="game-heading">
                  <h2>No project open</h2>
                  <p className="text-sm text-muted-foreground">Open or create a project to start editing.</p>
                </header>
                <Button onClick={() => actions.setProjectsOpen(true)}><FolderOpen aria-hidden="true" />Open Projects</Button>
              </div>
            </ScrollArea>
          </section>
        )}

        {selected && (
          <>
            {game ? (
              <section className="view" aria-label={tab} data-view={tab} data-asset-canvas={assetOnCanvas} key={game.id}>
                {tab === 'Project' && <ProjectWorkspace game={game} section={projectSection} />}
                {!sceneTools && tab !== 'Project' && (imagePreview && asset ? <ImageAssetCanvas
                  key={imagePreview} title={assetTitle(asset)} src={imagePreview} /> :
                  <ScrollArea className="view-scroll" horizontal={false} viewport={{ 'aria-label': tab + ' content' }}>
                    <div className="view-scroll-content">
                      {catalogView ? content || creatingContent !== undefined ? <ContentWorkspace game={game} kind={contentKind} selected={content}
                        key={`${game.id}/${contentKind}/${contentId ?? ''}/${creatingContent ?? ''}`}
                        startCreating={creatingContent !== undefined}
                        backToCollection={() => browseContent(contentKind)}
                        mediaUrl={(id) => assetPreviewUrl(game.id, id, refresh, undefined)}
                        remove={(record) => requestRemoval({ kind: 'content', id: record.id }, record.title)}
                        onSaved={(catalog, record) => {
                          setNewContent(undefined);
                          actions.acceptCatalog(game.id, catalog, record);
                        }} /> : <ContentCollection game={game} kind={contentKind} references={references}
                          query={collectionSearch[collectionKey] ?? ''} search={(value) => setCollectionSearch((current) => ({ ...current, [collectionKey]: value }))}
                          pick={chooseContent} create={() => createContent(contentKind)} /> : assetDetails}
                    </div>
                  </ScrollArea>)}
                {sceneTools && <div className="scene-workspace">
                  {game.scenes ? <>
                    <div className="scene-view-layer" inert={tab !== 'Scenes'}>
                      {scene ? <HotspotEditor key={`${scene.id}:${scene.references.map(({ assetId }) => assetId).join(',')}`}
                        game={game} scene={scene} variant={sceneVariant} selected={hotspotId}
                        pointMode={chatPointMode} scenePoints={scenePoints} onPointModeDone={finishMarkingPoints} onPoint={(point) => {
                          setChatPoint({ sceneId: scene.id, ...(sceneVariant ? { variantId: sceneVariant.id } : {}), ...point });
                        }}
                        inspectorTarget={inspectorTarget} openInspector={() => actions.showTool('inspector')}
                        revealInspector={actions.revealInspector}
                        prepareDrawing={() => actions.prepareDrawing(!sidebarsOverlay)}
                        choose={(hotspot) => selectScenePart(scene, hotspot ? hotspotSubject(scene, hotspot) : undefined, hotspot)}
                        onSave={(scenes) => actions.acceptScenes(game.id, scenes)} />
                        : <p className="notice">Add a scene to open its canvas.</p>}
                    </div>
                    <div className="scene-view-layer" inert={tab !== 'Flow'}>
                      <Suspense fallback={<FlowLoading />}>
                        <SceneGraph key={game.id} ref={sceneGraph} gameId={game.id} active={tab === 'Flow' && !settingsOpen}
                          cameras={flowCameras} layouts={flowLayouts} scenes={game.scenes}
                          catalog={game.catalog} startSceneId={game.game?.startSceneId} selected={scene?.id} selectedBundle={savedFlowBundle?.id}
                          relatedBundles={hotspotId || currentEntranceId || placedPart?.kind === 'prop' ? partBundleIds : undefined}
                          preview={previewFlowScene}
                          choose={(sceneId) => {
                            const record = gameScenes?.find(({ id }) => id === sceneId);
                            if (record) selectScenePart(record);
                          }}
                          inspectBundle={inspectFlowBundle}
                          connection={savedConnection}
                          proposeConnection={(connection) => {
                            setFlowRoute(undefined);
                            setEntranceFocus(undefined);
                            setFlowConnection({ gameId: game.id, connection });
                            actions.chooseScene(game.id, connection.source, { inspect: true });
                          }}
                          openCanvas={(sceneId) => actions.chooseScene(game.id, sceneId, { openCanvas: true })} />
                      </Suspense>
                    </div>
                    <ToggleGroup aria-label="Scene view" className="viewport-toolbar scene-view-switch" inert={chatPointMode}
                      value={[tab]} onValueChange={([view]) => {
                        if (view === 'Scenes' || view === 'Flow') actions.showSceneView(view);
                      }}>
                      {sceneViews.map(({ value, label, Icon }) =>
                        <Toggle key={value} value={value} aria-label={label} title={label} data-slot="button"
                          className={buttonVariants({ variant: tab === value ? 'secondary' : 'ghost' })}>
                          <Icon aria-hidden="true" /><span>{label}</span>
                        </Toggle>)}
                    </ToggleGroup>
                  </> : <p className="notice">The scene manifest has errors. See Project → Validation for details.</p>}
                </div>}
              </section>
            ) : <p className="notice" role="status">Loading game…</p>}
          </>
        )}
      </section>
      </div>
      {game && <aside id="studio-tools" className="tools-sidebar" aria-label="Inspector and Codex" hidden={!toolsVisible} inert={chatPointMode}>
        <Tabs.Root className="tools-layout" value={toolTab}
          onValueChange={(value) => {
            if (value === 'inspector' || value === 'codex') actions.showTool(value);
          }}>
          <Tabs.List aria-label="Tool panel" className="tool-tabs">
            <Tabs.Tab value="inspector" aria-label="Inspector" title="Inspector" onClick={() => actions.showTool('inspector')}>
              <SlidersHorizontal size={15} aria-hidden="true" /><span>Inspector</span>
            </Tabs.Tab>
            <Tabs.Tab value="codex" aria-label="Codex" title="Codex" onClick={() => actions.showTool('codex')}>
              <MessageSquare size={15} aria-hidden="true" /><span>Codex</span>
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="inspector" className="tool-body" keepMounted>
            <ScrollArea className="tools-inspector" horizontal={false} viewport={{ 'aria-label': 'Inspector content' }}>
            <div className="inspector-content">
            {currentConnection && <SceneConnectionDraft key={currentConnection.source + '/' + currentConnection.target}
              game={game} connection={currentConnection} close={() => setFlowConnection(undefined)}
              askCodex={() => {
                actions.draftConnection(game.id, currentConnection.source, currentConnection.target);
                setFlowConnection(undefined);
              }}
              saved={(scenes, interactionId) => {
                actions.acceptScenes(game.id, scenes);
                setFlowConnection(undefined);
                const source = scenes.find(({ id }) => id === currentConnection.source);
                const interaction = source?.hotspots.find(({ id }) => id === interactionId);
                if (source && interaction) selectScenePart(source, { kind: 'hotspot', id: interaction.id, label: interaction.label });
              }} />}
            {currentFlowBundle && !currentFlowRoute && <SceneRouteList bundle={currentFlowBundle} game={game}
              back={() => { if (scene) selectScenePart(scene); else setFlowRoute(undefined); }}
              select={(route) => inspectExactRoute(route, currentFlowBundle)} />}
            {currentFlowRoute && <SceneRouteInspection key={currentFlowRoute.id} route={currentFlowRoute} game={game}
              editLinked={(id) => openReference({ kind: 'content', contentId: id })}
              remove={() => requestRemoval({ kind: 'route', id: currentFlowRoute.recordId, sceneId: currentFlowRoute.source,
                targetId: currentFlowRoute.target, routeKind: currentFlowRoute.kind }, currentFlowRoute.label)}
              back={() => {
                if (currentFlowBundle) setFlowRoute({ gameId: game.id, sceneId: scene?.id, bundleId: currentFlowBundle.id });
              }}
              edit={async () => {
                let interactionId = currentFlowRoute.recordId;
                if (currentFlowRoute.kind === 'entrance') {
                  const response = await studioPost('connect-scenes', { gameId: game.id, sceneId: currentFlowRoute.source,
                    targetId: currentFlowRoute.target, legacyId: currentFlowRoute.recordId });
                  const { scenes } = await response.json() as { scenes: NonNullable<GameInspection['scenes']> };
                  const converted = scenes.find(({ id }) => id === currentFlowRoute.source)?.hotspots.at(-1);
                  if (!converted) throw new Error('The draft interaction could not be found.');
                  actions.acceptScenes(game.id, scenes);
                  interactionId = converted.id;
                }
                setFlowRoute(undefined);
                setEntranceFocus(undefined);
                setPlacedFocus(undefined);
                actions.chooseScene(game.id, currentFlowRoute.source, { hotspot: interactionId, openCanvas: true, inspect: true });
              }}
              showScene={(sceneId) => {
                const record = gameScenes?.find(({ id }) => id === sceneId);
                if (record) selectScenePart(record, undefined, undefined, true);
              }} />}
            {sceneTools && scene ? <>
              <div className="scene-inspection" hidden={!!currentFlowBundle || !!currentConnection}>
              <header className="scene-inspection-heading">
                {(hotspotLabel || placedPart || entrance) && <Button variant="ghost" size="xs" onClick={() => selectScenePart(scene)}>
                  <ArrowLeft aria-hidden="true" />{scene.title}
                </Button>}
                <p>{placedPart ? placedPart.kind === 'prop' ? 'Placed prop' : 'Placed actor'
                  : entrance || (inspectedHotspot && !inspectedHotspot.bounds) ? 'Draft interaction'
                    : hotspotLabel ? 'Interaction' : inspectedVariant ? 'Scene variant' : 'Scene'}</p>
                <div className="flex w-full min-w-0 items-center justify-between gap-2">
                  <h2>{placedPart?.label ?? entrance?.label ?? hotspotLabel ?? (inspectedVariant ? inspectedVariant.label : scene.title)}</h2>
                  {!placedPart && !entrance && <IconButton label={hotspotLabel ? 'Delete hotspot' : inspectedVariant ? 'Delete variant' : 'Delete scene'}
                    variant="destructive" size="icon-sm"
                    onClick={() => {
                      if (hotspotLabel && hotspotId) requestRemoval({ kind: 'hotspot', id: hotspotId, sceneId: scene.id }, hotspotLabel);
                      else if (inspectedVariant) requestRemoval({ kind: 'variant', id: inspectedVariant.id, sceneId: scene.id }, inspectedVariant.label);
                      else requestRemoval({ kind: 'scene', id: scene.id }, scene.title);
                    }}><Trash2 aria-hidden="true" /></IconButton>}
                </div>
                {inspectedVariant && !hotspotLabel && <small>{scene.title}</small>}
              </header>
              {placedPart && (placedArtwork || placedContent) && <section className="reference-editor content-artwork" aria-label="Object references">
                <header><h3>References</h3></header>
                {placedArtwork && <figure>
                  <img src={assetPreviewUrl(game.id, placedArtwork.id, refresh, undefined)} alt={placedPart.label} />
                  <figcaption><Button variant="link" onClick={() => openReference({ kind: 'asset', assetId: placedArtwork.id })}>
                    {placedArtwork.title ?? placedArtwork.id}
                  </Button></figcaption>
                </figure>}
                {placedContent && <Button variant="ghost" size="sm" className="inspector-record"
                  onClick={() => openReference({ kind: 'content', contentId: placedContent.id })}>
                  <span>{placedContent.title}</span><ChevronRight aria-hidden="true" />
                </Button>}
              </section>}
              <div className="hotspot-tools-slot" ref={setInspectorTarget} hidden={tab !== 'Scenes'} />
              {hotspotId && <RecordReferences game={game} references={references} record={{ kind: 'hotspot', sceneId: scene.id, hotspotId }}
                direction="outgoing" navigate={openReference} />}
              {tab === 'Flow' && partRoutes.length > 1 && <section className="reference-editor" aria-label="Related scene routes">
                <header><h3>Routes</h3></header>
                <ul>{partRoutes.map(({ route, bundle }) => <li key={route.id}>
                  <Button variant="ghost" className="inspector-record" onClick={() => inspectExactRoute(route, bundle)}>
                    <span className="truncate">{route.label} · {gameScenes?.find(({ id }) => id === route.target)?.title ?? route.target}</span>
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </li>)}</ul>
              </section>}
              {tab === 'Flow' && hotspotLabel && !partRoutes.length && <p className="notice">{hotspotLabel} has no authored scene transition.</p>}
              {tab === 'Flow' && hotspotLabel && <Button variant="outline" onClick={() =>
                actions.chooseScene(game.id, scene.id, { hotspot: hotspotId, openCanvas: true, inspect: true })}>Open hotspot on canvas</Button>}
              <div hidden={!!hotspotLabel && !placedPart}>
              <SceneInspector key={`${game.id}/${scene.id}`} game={game} scene={scene}
                entranceId={currentEntranceId} variantId={inspectedVariant?.id} inspectScene={inspectingScene}
                placedPart={placedPart}
                referenceIndex={reference?.sceneId === scene.id ? reference.index : undefined}
                contents={<>
                  {scene.hotspots.length > 0 && <section className="reference-editor" aria-label="Interactions">
                    <header><h3>Interactions</h3></header>
                    <ul>{scene.hotspots.map(({ id, label }) =>
                      <li key={id}>
                        <RecordContextMenu label="Delete hotspot" remove={() => requestRemoval({ kind: 'hotspot', id, sceneId: scene.id }, label)}>
                          <Button type="button" variant="ghost" size="sm" className="inspector-record"
                            onClick={() => selectScenePart(scene, { kind: 'hotspot', id, label })}>{label}<ChevronRight aria-hidden="true" /></Button>
                        </RecordContextMenu>
                      </li>)}</ul>
                  </section>}
                  <RecordReferences game={game} references={references} record={{ kind: 'scene', sceneId: scene.id }}
                    direction="outgoing" navigate={openReference} />
                </>}
                mediaActions={!sceneArtwork(game, scene) && <div className="hotspot-list">
                  <AttachFile gameId={game.id} target={{ scene: scene.id }} kind="image" label="Attach scene image"
                    uploaded={(result) => actions.acceptAssets(game.id, result)} />
                  <Button type="button" variant="outline" onClick={() => actions.draftAuthoring(game.id, 'scene', scene.id)}>
                    <Sparkles aria-hidden="true" />Create with Codex
                  </Button>
                </div>}
                onSave={(scenes) => actions.acceptScenes(game.id, scenes, true)} />
              </div>
              </div>
              </>
              : catalogView && content ? <>
                {returnToScene && <Button variant="ghost" size="xs" onClick={() => {
                  actions.chooseScene(game.id, returnToScene.sceneId, { hotspot: returnToScene.hotspot,
                    variant: returnToScene.variant ?? null });
                  setContentOrigin(undefined);
                }}><ArrowLeft aria-hidden="true" />Back to scene</Button>}
                <RecordReferences game={game} references={references} record={{ kind: 'content', contentId: content.id }}
                  empty="No usages recorded." navigate={openReference} />
                <RecordReferences game={game} references={references} record={{ kind: 'content', contentId: content.id }}
                  direction="outgoing" navigate={openReference} />
                {game.diagnostics.filter(({ target }) => target?.kind === 'content' && target.contentId === content.id)
                  .map(({ message }, index) => <ErrorAlert key={index}>{message}</ErrorAlert>)}
              </> : tab === 'Assets' && asset ? <>
                {assetOnCanvas && assetDetails}
                <RecordReferences game={game} references={references} record={{ kind: 'asset', assetId: asset.id }} navigate={openReference} />
              </> : <p className="notice">Select a record to inspect it.</p>}
            </div>
            </ScrollArea>
          </Tabs.Panel>
          <Tabs.Panel value="codex" className="tool-body tools-chat" keepMounted>
            <StudioChat key={game.id} game={game} studioElement={studioElement}
              active={chatActive} draft={chatDraft}
              selection={sceneTools && scene ? { sceneId: scene.id, ...(hotspotId ? { hotspotId } : {}), ...(sceneVariant ? { variantId: sceneVariant.id } : {}) }
                : catalogView && content ? { contentId: content.id }
                  : tab === 'Assets' && asset ? { assetId: asset.id } : {}}
              canMarkPoint={canMarkPoint} pointMode={chatPointMode} pointAnnotation={chatPoint} onScenePointsChange={setChatScenePoints}
              onPointModeChange={setChatPointMode} onPointAnnotationHandled={() => setChatPoint(null)}
              onChange={actions.refreshWorkspace} />
          </Tabs.Panel>
        </Tabs.Root>
      </aside>}
    </main>
  );
}

function RailTooltip({ children, side = 'right' }: { children: string; side?: 'right' | 'bottom' }) {
  return <Tooltip.Portal>
    <Tooltip.Positioner side={side} sideOffset={8} className="appearance-positioner">
      <Tooltip.Popup className="studio-tooltip" role="tooltip">{children}</Tooltip.Popup>
    </Tooltip.Positioner>
  </Tooltip.Portal>;
}

function PlaytestControl({ gameId }: { gameId: string | undefined }) {
  const preview = useStudio((state) => state.preview);
  const playPending = useStudio((state) => state.playPending);
  const actions = useStudio((state) => state.actions);

  async function togglePlaytest() {
    const { playPending, preview } = useStudio.getState();
    if (playPending || !gameId) return;
    const starting = preview?.gameId !== gameId;
    const tab = starting ? window.open('about:blank', '_blank') : null;
    if (tab) {
      tab.opener = null;
      tab.document.title = 'Starting playtest';
      tab.document.body.textContent = 'Starting playtest…';
    }
    actions.startPlaytestRequest();
    let failure: string | undefined;
    try {
      if (preview) {
        await studioPost('stop-playtest', { gameId: preview.gameId });
        actions.setPreview(undefined);
        if (!starting) return;
      }
      const result = await studioPost('playtest', { gameId });
      const { url } = await result.json() as { url: string };
      actions.setPreview({ gameId, url });
      if (tab && !tab.closed) {
        tab.location.replace(url);
      }
    } catch (error) {
      tab?.close();
      failure = error instanceof Error ? error.message : 'Playtest failed.';
    } finally {
      actions.finishPlaytestRequest(failure);
    }
  }
  const playing = preview && preview.gameId === gameId;
  const label = playPending ? 'Working…' : playing ? 'Stop playtest' : 'Playtest';
  return <>
    <IconButton label={label} side="right"
      disabled={playPending || !gameId} onClick={() => void togglePlaytest()}>
      {playPending ? <Spinner /> : playing ? <>
        <span className="group-hover/button:hidden group-focus-visible/button:hidden"><Spinner /></span>
        <Square className="hidden group-hover/button:block group-focus-visible/button:block" aria-hidden="true" />
      </> : <Play aria-hidden="true" />}
    </IconButton>
    {playing && <Tooltip.Root>
      <Tooltip.Trigger render={<a className={buttonVariants({ variant: 'ghost', size: 'icon' })} href={preview.url}
        target="_blank" rel="noopener noreferrer" aria-label="Open playtest tab" />}>
        <ExternalLink size={15} aria-hidden="true" />
      </Tooltip.Trigger>
      <RailTooltip>Open playtest tab</RailTooltip>
    </Tooltip.Root>}
  </>;
}

function assetHasMedia(asset: Asset) {
  return !!asset.runtime || asset.sourceFiles.length > 0;
}

function assetPreviewUrl(gameId: string, assetId: string, refresh: number, path: string | undefined) {
  const query = new URLSearchParams({ refresh: String(refresh) });
  if (path) query.set('file', path);
  return `/api/studio/media/${gameId}/${assetId}?${query}`;
}

function ImageAssetCanvas({ title, src }: { title: string; src: string }) {
  const [imageSize, setImageSize] = useState<{ width: number; height: number }>();
  const [failed, setFailed] = useState(false);
  const { shell, zoom, ready, ...zoomActions } = useCanvasZoom(imageSize?.width || 1, imageSize?.height || 1, !!imageSize);
  return <div ref={shell} className="scene-stage-shell" data-drawing="false">
    <h2 className="floating-scene-name">{title}</h2>
    <CanvasViewport label="Image asset canvas">
      {failed ? <p className="notice">Preview unavailable for this file.</p> :
        <img src={src} alt={title} draggable={false} style={{ width: Math.max(1, (imageSize?.width ?? 1) * zoom),
          visibility: ready && imageSize ? undefined : 'hidden' }}
          onLoad={({ currentTarget }) => setImageSize({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
          onError={() => setFailed(true)} />}
    </CanvasViewport>
    <ViewportControls label="Canvas" target={shell} zoom={zoom}
      canZoomOut={!!imageSize && zoom > .05} canZoomIn={!!imageSize && zoom < 4} canFit={!!imageSize} {...zoomActions} />
  </div>;
}

function Assets({ game, refresh, asset, path, askCodex, uploaded, choose, deliverySaved, remove }: {
  game: GameInspection; refresh: number; asset: Asset | undefined; path: string | undefined;
  askCodex: (id: string) => void; uploaded: (result: UploadResult) => void;
  choose: (selection: AssetSelection) => void;
  deliverySaved: (assets: UploadResult['assets']) => void;
  remove: (id: string) => void;
}) {
  if (!game.assets) return <p className="notice">The asset manifest has errors. See Project → Validation for details.</p>;
  if (!game.assets.length) return <p className="notice">No asset records in <code>content/assets.json</code>.</p>;
  if (!asset) return <p className="notice">Choose an available asset from the sidebar.</p>;
  const mediaUrl = `/api/studio/media/${game.id}/${asset.id}`;
  const hasMedia = assetHasMedia(asset);
  const preview = assetPreviewUrl(game.id, asset.id, refresh, path);
  return (
    <article className="asset-detail">
      <header className="game-heading flex items-center justify-between gap-2">
        <h2>{assetTitle(asset)}</h2>
        <IconButton label="Delete asset record" variant="destructive" size="icon-sm" onClick={() => remove(asset.id)}>
          <Trash2 aria-hidden="true" />
        </IconButton>
      </header>
      {hasMedia ? <>
        <AssetVersions key={`${mediaUrl}:${refresh}`} url={mediaUrl} asset={asset} path={path} choose={choose} />
        {asset.kind === 'audio' && <AudioPreview url={preview} id={asset.id} key={preview} />}
      </> : <p className="notice">This asset has no registered files.</p>}
      {asset.delivery && <AssetDelivery key={asset.id} gameId={game.id} asset={asset} saved={deliverySaved} />}
      <dl className="facts">
        <div><dt>Asset ID</dt><dd><code>{asset.id}</code></dd></div>
        <div><dt>Type</dt><dd>{asset.kind}</dd></div>
        {asset.description && <div><dt>Description</dt><dd>{asset.description}</dd></div>}
        <div><dt>Source</dt><dd>{asset.provenance.source}</dd></div>
        <div><dt>Usage rights</dt><dd>{asset.provenance.rights}</dd></div>
        {asset.runtime && <div><dt>Runtime file</dt><dd><code>{asset.runtime}</code></dd></div>}
      </dl>
      {!asset.runtime && !asset.delivery && <div className="hotspot-list record-media" key={asset.id}>
        <AttachFile gameId={game.id} target={{ asset: asset.id }} kind={asset.kind} label="Attach file" uploaded={uploaded} />
        <Button variant="outline" onClick={() => askCodex(asset.id)}><Sparkles aria-hidden="true" />Create with Codex</Button>
      </div>}
    </article>
  );
}

type MediaDetails = {
  originals: { path: string; bytes: number | null }[];
  runtime: { bytes: number; extension: string; generated: boolean } | null;
  error?: string;
};

function bytesLabel(bytes: number) {
  return bytes >= 1_000_000 ? (bytes / 1_000_000).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1000)) + ' KB';
}

function AssetVersions({ url, asset, path, choose }: {
  url: string; asset: Asset; path: string | undefined; choose: (selection: AssetSelection) => void;
}) {
  const [details, setDetails] = useState<MediaDetails>();
  useEffect(() => {
    const controller = new AbortController();
    void fetch(url + '?details=1', { signal: controller.signal }).then(async (response) => {
      if (response.ok) setDetails(await response.json() as MediaDetails);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [url]);
  const runtime = details?.runtime;
  const fileInfo = (extension?: string, bytes?: number | null) =>
    [extension?.toUpperCase(), bytes != null ? bytesLabel(bytes) : undefined].filter(Boolean).join(' · ');
  const versions = [
    ...(asset.delivery || asset.runtime ? [{ id: 'runtime', file: undefined, label: 'Game-ready',
      info: fileInfo(runtime?.extension.slice(1), runtime?.bytes) }] : []),
    ...asset.sourceFiles.map((file, index) => ({
      id: `file:${file}`, file, label: index === 0 ? 'Original' : file.split('/').at(-1) ?? file,
      info: fileInfo(file.match(/\.([^./]+)$/)?.[1], details?.originals.find((original) => original.path === file)?.bytes),
    })),
  ];
  const active = versions.find(({ file }) => file === path) ?? versions[0];
  if (!active) return null;

  return <section className="mb-3 grid gap-1">
    {versions.length > 1 ? <ToggleGroup aria-label="Asset file previews" className="flex flex-wrap gap-1"
      value={[active.id]} onValueChange={([id]) => {
        const next = versions.find((version) => version.id === id);
        if (next) choose({ id: asset.id, path: next.file });
      }}>
      {versions.map(({ id, file, label, info }) => <Toggle key={id} value={id} data-slot="button"
        title={[file ?? label, info].filter(Boolean).join(' · ')}
        className={buttonVariants({ variant: active.id === id ? 'secondary' : 'ghost', size: 'xs',
          className: 'min-w-0 max-w-full' })}>
        <span className="truncate">{label}</span>
      </Toggle>)}
    </ToggleGroup> : <span className="text-xs font-medium">{active.label}</span>}
    {active.info && <Badge variant="outline" aria-live="polite">{active.info}</Badge>}
    {active.file && <code className="break-all text-muted-foreground">{active.file}</code>}
    {active.id === 'runtime' && runtime && !runtime.generated && asset.delivery &&
      <p className="text-xs text-muted-foreground">Uses the original file</p>}
    {details?.error && <p className="problem" role="status">{details.error}</p>}
  </section>;
}

function AssetDelivery({ gameId, asset, saved }: {
  gameId: string; asset: Asset; saved: (assets: UploadResult['assets']) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  return <div className="mb-3">
    <SelectField label="Game delivery" triggerClassName="h-7" value={asset.delivery} disabled={saving} onValueChange={async (delivery) => {
      setSaving(true);
      setError('');
      try {
        const response = await studioPost('asset-delivery', { gameId, assetId: asset.id, delivery });
        const { assets } = await response.json() as Pick<UploadResult, 'assets'>;
        saved(assets);
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : 'Could not update game delivery.');
      } finally { setSaving(false); }
    }} options={[
      { value: 'auto', label: 'Automatic' },
      ...(asset.kind === 'image' ? [{ value: 'lossless', label: 'Lossless' }] : []),
      { value: 'original', label: 'Original file' },
    ]} />
    {error && <p className="problem" role="alert">{error}</p>}
  </div>;
}

function AudioPreview({ url, id }: { url: string; id: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="notice">Preview unavailable for this file.</p>;
  return <audio className="audio-preview" src={url} controls preload="metadata"
    aria-label={id} onError={() => setFailed(true)} />;
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing Studio root.');
createRoot(root).render(<Tooltip.Provider delay={350}><Studio /></Tooltip.Provider>);
