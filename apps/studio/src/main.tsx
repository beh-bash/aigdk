import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useShallow } from 'zustand/react/shallow';
import { Tabs } from '@base-ui/react/tabs';
import { AudioLines, Box, ExternalLink, FolderOpen, GitFork, Image, LayoutPanelLeft, MessageSquare, PanelLeft, PanelRight, Play, Plus, RefreshCw, SlidersHorizontal, Sparkles, Square } from 'lucide-react';
import type { RecordLink } from '@aigdk/schemas';
import type { GameInspection, StudioWorkspace } from './contracts.ts';
import { AppearanceMenu } from './appearance.tsx';
import { AssetNavigator, type AssetSelection } from './asset-navigator.tsx';
import { Button } from './button.tsx';
import { HotspotEditor } from './hotspot-editor.tsx';
import { SceneInspector } from './scene-inspector.tsx';
import { SceneNavigator } from './scene-navigator.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { AttachFile, CreateRecord, type Creation, type UploadResult } from './record-creation.tsx';
import { StudioChat } from './studio-chat.tsx';
import { StudioDialog } from './studio-dialog.tsx';
import { studioPost } from './studio-api.ts';
import { recordHref, useStudio, workspaceTabs } from './studio-store.ts';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource-variable/geist';
import './styles.css';

const viewIcons = { Overview: Box, Assets: AudioLines, Scenes: LayoutPanelLeft };
const SceneGraph = lazy(() => import('./scene-graph.tsx').then(({ SceneGraph }) => ({ default: SceneGraph })));
type Asset = NonNullable<GameInspection['assets']>[number];

function Studio() {
  const {
    requested, snapshot, error, target, assetSelection, tab, sceneView, toolsOpen, navigationOpen,
    toolTab, projectsOpen, creation, chatDraft, reference, refresh, actions,
  } = useStudio(useShallow((state) => ({
    requested: state.requested, snapshot: state.snapshot, error: state.error,
    target: state.target, assetSelection: state.assetSelection, tab: state.tab, sceneView: state.sceneView,
    toolsOpen: state.toolsOpen, navigationOpen: state.navigationOpen, toolTab: state.toolTab,
    projectsOpen: state.projectsOpen, creation: state.creation, chatDraft: state.chatDraft,
    reference: state.reference, refresh: state.refresh, actions: state.actions,
  })));
  const [inspectorTarget, setInspectorTarget] = useState<HTMLDivElement | null>(null);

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
  const asset = assetSelection ? game?.assets?.find(({ id }) => id === assetSelection.id) : game?.assets?.[0];
  const chosenAssetPath = assetSelection?.path;
  const assetPath = chosenAssetPath && (asset?.runtime === chosenAssetPath || asset?.sourceFiles.includes(chosenAssetPath))
    ? chosenAssetPath : asset?.runtime ?? asset?.sourceFiles[0];
  const scene = game?.scenes?.find(({ id }) => id === target?.sceneId) ?? game?.scenes?.[0];
  const hotspotId = target?.kind === 'hotspot' && scene?.id === target.sceneId ? target.hotspotId : undefined;
  function chooseAsset(selection: AssetSelection) {
    if (game) actions.chooseAsset(game.id, selection);
  }

  function completeCreation(record: Creation, askCodex: boolean) {
    if (game) actions.completeCreation(game.id, record, askCodex);
  }

  return (
    <main className="studio" onDragStart={(event) => event.preventDefault()}>
      <Tabs.Root className="studio-shell" value={sceneView} data-slot="tabs"
        onValueChange={(value) => { if (value === 'canvas' || value === 'flow') actions.showSceneView(value); }}>
      <header className="masthead">
        <div className="masthead-brand">
          <Button variant="ghost" size="icon" aria-controls="workspace-sidebar" aria-expanded={navigationOpen}
            aria-label="Toggle workspace sidebar" title="Toggle workspace sidebar" onClick={actions.toggleNavigation}><PanelLeft /></Button>
          <h1>AIGDK Studio</h1>
          <Button variant="outline" onClick={() => actions.setProjectsOpen(true)}><FolderOpen /> Projects</Button>
        </div>
        <div className="editor-tabs">
        {game?.scenes && <Tabs.List aria-label="Scene workspace view" className="view-tabs" data-slot="tabs-list">
          <Tabs.Tab value="canvas" data-slot="tabs-trigger" onClick={() => actions.showSceneView('canvas')}><Image aria-hidden="true" size={15} /> Canvas</Tabs.Tab>
          <Tabs.Tab value="flow" data-slot="tabs-trigger" onClick={() => actions.showSceneView('flow')}><GitFork aria-hidden="true" size={15} /> Flow</Tabs.Tab>
        </Tabs.List>}
        {game && <PlaytestControl gameId={game.id} />}
        </div>
        <div className="masthead-actions">
          {game && <Button variant="ghost" size="icon" aria-controls="studio-tools" aria-label="Toggle Inspector and Codex panel"
            title={toolsOpen ? 'Hide Inspector and Codex' : 'Show Inspector and Codex'}
            aria-expanded={toolsOpen} onClick={actions.toggleTools}><PanelRight aria-hidden="true" /></Button>}
          <Button variant="ghost" size="icon" aria-label="Refresh workspace" title="Refresh workspace"
            onClick={actions.refreshWorkspace}><RefreshCw aria-hidden="true" /></Button>
          <AppearanceMenu />
        </div>
      </header>
      <StudioDialog open={projectsOpen} onOpenChange={actions.setProjectsOpen} title="Open project">
        <div className="project-list">
          {snapshot?.games.map((entry) => <Button key={entry.id} variant={entry.id === pickerValue ? 'default' : 'outline'}
            aria-current={entry.id === pickerValue ? 'true' : undefined} onClick={() => actions.chooseGame(entry.id)}>
            <FolderOpen /><span>{entry.title}</span><code>{entry.id}</code>
          </Button>)}
          {!snapshot?.games.length && <p className="notice">No projects found.</p>}
        </div>
      </StudioDialog>
      {game && creation && <CreateRecord kind={creation} gameId={game.id} close={() => actions.setCreation(undefined)} created={completeCreation} />}

      <div className="studio-layout" data-has-tools={!!game} data-tools-open={toolsOpen} data-navigation-open={navigationOpen}>
      <aside id="workspace-sidebar" className="workspace-sidebar" aria-label="Workspace sidebar" data-expanded={navigationOpen}>
        {selected && <Tabs.Root value={tab} orientation={navigationOpen ? 'horizontal' : 'vertical'}
          onValueChange={(value) => {
            if (value === 'Overview' || value === 'Scenes' || value === 'Assets') actions.showView(value);
          }}>
          <Tabs.List className="workspace-views" aria-label="Studio views">
          {workspaceTabs.map((view) => {
            const Icon = viewIcons[view];
            return <Tabs.Tab key={view} value={view} aria-label={view} title={view}>
              <Icon aria-hidden="true" size={15} /><span>{view}</span>
            </Tabs.Tab>;
          })}
          </Tabs.List>
          <Tabs.Panel value="Overview" />
          <Tabs.Panel value="Assets">{navigationOpen && game?.assets && <>
            <div className="navigator-actions"><Button variant="outline" onClick={() => actions.setCreation('asset')}><Plus aria-hidden="true" />New asset</Button></div>
            <AssetNavigator key={game.id} assets={game.assets} selected={asset && { id: asset.id, path: assetPath }} choose={chooseAsset} />
          </>}</Tabs.Panel>
          <Tabs.Panel value="Scenes">{navigationOpen && game?.scenes && <>
            <div className="navigator-actions"><Button variant="outline" onClick={() => actions.setCreation('scene')}><Plus aria-hidden="true" />Add scene</Button></div>
            <SceneNavigator key={game.id} scenes={game.scenes}
            selected={scene?.id} onSelect={(id) => actions.chooseScene(game.id, id, { view: 'canvas' })} />
          </>}</Tabs.Panel>
        </Tabs.Root>}
      </aside>

      <section className="workspace" aria-label="Workspace" data-view={tab}>

        {error && <p className="notice problem" role="alert">{error}</p>}
        {snapshot && !snapshot.games.length && (
          <section className="empty">
            <h2>No games yet</h2>
            <p>Run <code>pnpm game:create &lt;id&gt;</code> from the workspace root, then run <code>pnpm install</code>.</p>
          </section>
        )}

        {selected && (
          <>
            {game ? (
              <section className="view" aria-label={tab} data-view={tab} key={game.id}>
                {tab === 'Overview' && <Overview game={game} />}
                {tab === 'Assets' && <Assets game={game} refresh={refresh} asset={asset} path={assetPath}
                  askCodex={(id) => actions.draftAuthoring(game.id, 'asset', id)} uploaded={(result) => {
                    actions.acceptAssets(game.id, result);
                    chooseAsset({ id: result.asset.id, path: result.asset.runtime });
                  }} />}
                {tab === 'Scenes' && <div className="scene-workspace">
                  {game.scenes ? <>
                    <Tabs.Panel value="canvas" className="scene-tab-panel" data-slot="tabs-content" keepMounted>
                      {scene ? <HotspotEditor key={`${scene.id}:${scene.references.map(({ assetId }) => assetId).join(',')}`}
                        game={game} scene={scene} selected={hotspotId}
                        inspectorTarget={inspectorTarget} showInspector={() => actions.showTool('inspector')}
                        prepareDrawing={() => actions.prepareDrawing(!window.matchMedia('(max-width: 1049px)').matches)}
                        choose={(hotspot) => actions.chooseScene(game.id, scene.id, { hotspot, inspect: !!hotspot })}
                        onSave={(scenes) => actions.acceptScenes(game.id, scenes)} />
                        : <p className="notice">Add a scene in Flow to open its canvas.</p>}
                    </Tabs.Panel>
                    <Tabs.Panel value="flow" className="scene-tab-panel flow-panel" data-slot="tabs-content">
                      <Suspense fallback={<p className="notice">Loading scene flow…</p>}>
                        <SceneGraph gameId={game.id} scenes={game.scenes} selected={scene?.id}
                          choose={(sceneId, hotspot) => actions.chooseScene(game.id, sceneId, { hotspot, inspect: !!hotspot })}
                          onSave={(scenes) => actions.acceptScenes(game.id, scenes)} addScene={() => actions.setCreation('scene')} />
                      </Suspense>
                    </Tabs.Panel>
                  </> : <p className="notice">The scene manifest has errors. See Overview for validation details.</p>}
                </div>}
              </section>
            ) : <p className="notice" role="status">Loading game…</p>}
          </>
        )}
      </section>
      {game && <aside id="studio-tools" className="tools-sidebar" aria-label="Inspector and Codex" hidden={!toolsOpen}>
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
            <div ref={setInspectorTarget} />
            {tab === 'Scenes' && scene && <details className="scene-details"><summary>Scene contents</summary>
              <dl className="facts">
                <div><dt>Entrances</dt><dd>{scene.entrances.map(({ label }) => label).join(', ') || 'None'}</dd></div>
                <div><dt>Props</dt><dd>{scene.props.map(({ label }) => label).join(', ') || 'None'}</dd></div>
                <div><dt>Hotspots</dt><dd>{scene.hotspots.length ? <ul>{scene.hotspots.map(({ id, label }) =>
                  <li key={id}><button type="button" className="record-link" onClick={() => actions.chooseScene(game.id, scene.id, { hotspot: id })}>{label}</button></li>)}</ul> : 'None'}</dd></div>
                <div><dt>References</dt><dd>{scene.references.length ? <ul>{scene.references.map(({ assetId }, index) =>
                  <li key={`${assetId}:${index}`}><button type="button" className="record-link" onClick={() => actions.chooseScene(game.id, scene.id, { reference: index })}>{assetId}</button></li>)}</ul> : 'None'}</dd></div>
              </dl>
            </details>}
            {tab === 'Scenes' && scene ? <>
              {!scene.references.some(({ assetId }) => game.assets?.some((entry) => entry.id === assetId && entry.kind === 'image' && entry.runtime)) &&
                <div className="record-media" key={scene.id}>
                  <h2>Scene image</h2>
                  <div className="hotspot-list">
                    <AttachFile gameId={game.id} target={{ scene: scene.id }} kind="image" label="Attach scene image"
                      uploaded={(result) => actions.acceptAssets(game.id, result)} />
                    <Button variant="outline" onClick={() => actions.draftAuthoring(game.id, 'scene', scene.id)}><Sparkles aria-hidden="true" />Create with Codex</Button>
                  </div>
                </div>}
              <SceneInspector key={`${game.id}/${scene.id}`} game={game} scene={scene}
              referenceIndex={reference?.sceneId === scene.id ? reference.index : undefined}
              onSave={(scenes) => actions.acceptScenes(game.id, scenes, true)} />
              </>
              : <p className="notice">Select a scene or hotspot to inspect it.</p>}
            </div>
            </ScrollArea>
          </Tabs.Panel>
          <Tabs.Panel value="codex" className="tool-body tools-chat" keepMounted>
            <StudioChat key={game.id} game={game} active={toolTab === 'codex' && toolsOpen} draft={chatDraft}
              selection={tab === 'Scenes' && scene ? { sceneId: scene.id, ...(hotspotId ? { hotspotId } : {}) } : {}}
              onChange={actions.refreshWorkspace} />
          </Tabs.Panel>
        </Tabs.Root>
      </aside>}
      </div>
      </Tabs.Root>
    </main>
  );
}

function PlaytestControl({ gameId }: { gameId: string }) {
  const preview = useStudio((state) => state.preview);
  const playPending = useStudio((state) => state.playPending);
  const playError = useStudio((state) => state.playError);
  const actions = useStudio((state) => state.actions);

  async function togglePlaytest() {
    const { playPending, preview } = useStudio.getState();
    if (playPending) return;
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
  const playing = preview?.gameId === gameId;
  return <div className="playtest-control">
    <Button variant="outline" disabled={playPending} onClick={() => void togglePlaytest()}>
      {playing ? <Square /> : <Play />}
      {playPending ? 'Working…' : playing ? 'Stop playtest' : 'Playtest'}
    </Button>
    {playing && <a className="preview-link" href={preview.url} target="_blank" rel="noopener noreferrer"
      aria-label="Open playtest tab" title="Open playtest tab"><ExternalLink size={15} aria-hidden="true" /></a>}
    {playError && <p className="playtest-error problem" role="alert">{playError}</p>}
  </div>;
}

function Overview({ game }: { game: GameInspection }) {
  return (
    <div className="overview-content">
      <header className="game-heading">
        <h2>{game.title}</h2>
        <code>games/{game.id}/</code>
      </header>
      <dl className="facts">
        <div><dt>Schema version</dt><dd>{game.game?.schemaVersion ?? 'Unavailable'}</dd></div>
        <div><dt>Asset records</dt><dd>{game.assets?.length ?? 'Unavailable'}</dd></div>
        <div><dt>Scenes</dt><dd>{game.scenes?.length ?? 'Unavailable'}</dd></div>
      </dl>
      <section className="overview-validation" aria-label="Validation"><Validation game={game} /></section>
    </div>
  );
}

function Assets({ game, refresh, asset, path, askCodex, uploaded }: {
  game: GameInspection; refresh: number; asset: Asset | undefined; path: string | undefined;
  askCodex: (id: string) => void; uploaded: (result: UploadResult) => void;
}) {
  if (!game.assets) return <p className="notice">The asset manifest has errors. See Overview for validation details.</p>;
  if (!game.assets.length) return <p className="notice">No asset records in <code>content/assets.json</code>.</p>;
  if (!asset) return <p className="notice">Choose an available asset from the sidebar.</p>;
  const query = new URLSearchParams({ refresh: String(refresh) });
  if (path) query.set('file', path);
  return (
    <article className="asset-detail">
      <header className="game-heading"><h2>{path?.split('/').at(-1) ?? asset.title ?? asset.id}</h2>
        {path && <code>{path}</code>}
      </header>
      {path ? <Preview kind={asset.kind} url={`/api/studio/media/${game.id}/${asset.id}?${query}`} id={asset.id}
        key={`${asset.id}:${path}:${refresh}`} /> : <p className="notice">This asset has no registered files.</p>}
      <dl className="facts">
        <div><dt>Asset ID</dt><dd><code>{asset.id}</code></dd></div>
        <div><dt>Type</dt><dd>{asset.kind}</dd></div>
        {asset.title && path && <div><dt>Title</dt><dd>{asset.title}</dd></div>}
        {asset.description && <div><dt>Description</dt><dd>{asset.description}</dd></div>}
        <div><dt>Source</dt><dd>{asset.provenance.source}</dd></div>
        <div><dt>Usage rights</dt><dd>{asset.provenance.rights}</dd></div>
        {asset.runtime && <div><dt>Runtime file</dt><dd><code>{asset.runtime}</code></dd></div>}
        {!!asset.sourceFiles.length && <div><dt>Original files</dt><dd>
          <ul>{asset.sourceFiles.map((file, index) => <li key={`${file}:${index}`}><code>{file}</code></li>)}</ul>
        </dd></div>}
      </dl>
      {!asset.runtime && <div className="hotspot-list record-media" key={asset.id}>
        <AttachFile gameId={game.id} target={{ asset: asset.id }} kind={asset.kind} label="Attach file" uploaded={uploaded} />
        <Button variant="outline" onClick={() => askCodex(asset.id)}><Sparkles aria-hidden="true" />Create with Codex</Button>
      </div>}
    </article>
  );
}

function Preview({ kind, url, id }: { kind: Asset['kind']; url: string; id: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="notice">Preview unavailable for this file.</p>;
  return kind === 'image'
    ? <img className="image-preview" src={url} alt={id} onError={() => setFailed(true)} />
    : <audio className="audio-preview" src={url} controls preload="metadata"
      aria-label={id} onError={() => setFailed(true)} />;
}

function CheckStatus({ count }: { count: number }) {
  return <span className={count ? 'check-status problem' : 'check-status success'}>
    {count ? `${count} ${count === 1 ? 'issue' : 'issues'}` : 'Passed'}
  </span>;
}

function Validation({ game }: { game: GameInspection }) {
  return (
    <>
      <header className="checks-heading"><h2>Validation</h2><CheckStatus count={game.diagnostics.length} /></header>
      {game.diagnostics.length ? (
        <ul className="diagnostics">
          {game.diagnostics.map(({ message, target }, index) => <li key={`${index}:${message}`}>
            {message}
            {target && <a className="record-link block" href={recordHref(game.id, target)}>Open {target.kind}</a>}
          </li>)}
        </ul>
      ) : <p className="notice">Manifests and asset references are valid.</p>}
    </>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing Studio root.');
createRoot(root).render(<Studio />);
