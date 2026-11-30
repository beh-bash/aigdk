import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Tabs } from '@base-ui/react/tabs';
import { AudioLines, Box, CheckCircle2, ExternalLink, FolderOpen, GitFork, Image, LayoutPanelLeft, MessageSquare, PanelLeft, PanelRight, Play, RefreshCw, SlidersHorizontal, Square } from 'lucide-react';
import type { RecordLink, SceneManifest } from '@aigdk/schemas';
import type { GameInspection, StudioWorkspace } from './contracts.ts';
import { AppearanceMenu } from './appearance.tsx';
import { AssetNavigator, type AssetSelection } from './asset-navigator.tsx';
import { Button } from './button.tsx';
import { HotspotEditor } from './hotspot-editor.tsx';
import { SceneInspector } from './scene-inspector.tsx';
import { SceneNavigator } from './scene-navigator.tsx';
import { StudioChat } from './studio-chat.tsx';
import { StudioDialog } from './studio-dialog.tsx';
import { studioPost } from './studio-api.ts';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource-variable/geist';
import './styles.css';

const tabs = ['Overview', 'Assets', 'Scenes', 'Checks'] as const;
const viewIcons = { Overview: Box, Assets: AudioLines, Scenes: LayoutPanelLeft, Checks: CheckCircle2 };
const SceneGraph = lazy(() => import('./scene-graph.tsx').then(({ SceneGraph }) => ({ default: SceneGraph })));
type Tab = (typeof tabs)[number];
type Asset = NonNullable<GameInspection['assets']>[number];

function readTarget(): RecordLink | null {
  const query = new URLSearchParams(window.location.search);
  const assetId = query.get('asset');
  if (assetId) return { kind: 'asset', assetId };
  const sceneId = query.get('scene');
  const hotspotId = query.get('hotspot');
  if (sceneId && hotspotId) return { kind: 'hotspot', sceneId, hotspotId };
  return sceneId ? { kind: 'scene', sceneId } : null;
}

function recordHref(gameId: string, record: RecordLink): string {
  const query = new URLSearchParams({ game: gameId });
  if (record.kind === 'asset') query.set('asset', record.assetId);
  else {
    query.set('scene', record.sceneId);
    if (record.kind === 'hotspot') query.set('hotspot', record.hotspotId);
  }
  return `?${query}`;
}

function Studio() {
  const [requested, setRequested] = useState(() => new URL(window.location.href).searchParams.get('game') ?? '');
  const [snapshot, setSnapshot] = useState<StudioWorkspace>();
  const [error, setError] = useState('');
  const [target, setTarget] = useState(readTarget);
  const [assetSelection, setAssetSelection] = useState<AssetSelection | undefined>(() => {
    const query = new URLSearchParams(window.location.search);
    const id = query.get('asset');
    return id ? { id, path: query.get('file') ?? undefined } : undefined;
  });
  const [tab, setTab] = useState<Tab>(target?.kind === 'asset' ? 'Assets' : 'Scenes');
  const [sceneView, setSceneView] = useState<'canvas' | 'flow'>('canvas');
  const [toolsOpen, setToolsOpen] = useState(() => window.innerWidth >= 1050);
  const [navigationOpen, setNavigationOpen] = useState(() => window.innerWidth >= 720);
  const [toolTab, setToolTab] = useState<'inspector' | 'codex'>('inspector');
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [preview, setPreview] = useState<{ gameId: string; url: string }>();
  const [playPending, setPlayPending] = useState(false);
  const [playError, setPlayError] = useState('');
  const [inspectorTarget, setInspectorTarget] = useState<HTMLDivElement | null>(null);
  const [reference, setReference] = useState<{ sceneId: string; index: number }>();
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function readWorkspace() {
      try {
        const query = new URLSearchParams({ game: requested });
        const response = await fetch(`/api/studio/workspace?${query}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? 'Could not read the workspace.');
        if (!controller.signal.aborted) {
          setSnapshot(data);
          setError('');
        }
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Studio is unavailable.');
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(readWorkspace, 3000);
      }
    }

    void readWorkspace();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [requested, refresh]);

  function chooseGame(id: string) {
    const url = new URL(window.location.href);
    url.searchParams.set('game', id);
    for (const key of ['asset', 'file', 'scene', 'hotspot']) url.searchParams.delete(key);
    window.history.replaceState(null, '', url);
    setTarget(null);
    setAssetSelection(undefined);
    setReference(undefined);
    setRequested(id);
    setProjectsOpen(false);
  }

  const selected = snapshot?.selected;
  const pickerValue = snapshot?.games.some((game) => game.id === requested) ? requested : selected?.id ?? '';
  const game = pickerValue === selected?.id ? selected : null;
  const asset = assetSelection ? game?.assets?.find(({ id }) => id === assetSelection.id) : game?.assets?.[0];
  const chosenAssetPath = assetSelection?.path;
  const assetPath = chosenAssetPath && (asset?.runtime === chosenAssetPath || asset?.sourceFiles.includes(chosenAssetPath))
    ? chosenAssetPath : asset?.runtime ?? asset?.sourceFiles[0];
  const sceneTarget = target?.kind === 'scene' || target?.kind === 'hotspot' ? target : null;
  const scene = game?.scenes?.find(({ id }) => id === sceneTarget?.sceneId) ?? game?.scenes?.[0];
  const hotspotId = sceneTarget?.kind === 'hotspot' && scene?.id === sceneTarget.sceneId ? sceneTarget.hotspotId : undefined;
  function chooseAsset(selection: AssetSelection) {
    if (!game) return;
    setAssetSelection(selection);
    const url = new URL(recordHref(game.id, { kind: 'asset', assetId: selection.id }), window.location.href);
    if (selection.path) url.searchParams.set('file', selection.path);
    window.history.replaceState(null, '', url);
  }
  function chooseScene(sceneId: string, hotspot?: string) {
    if (!game) return;
    const selection: RecordLink = hotspot ? { kind: 'hotspot', sceneId, hotspotId: hotspot } : { kind: 'scene', sceneId };
    setTarget(selection);
    setReference(undefined);
    window.history.replaceState(null, '', recordHref(game.id, selection));
  }
  function showInspector() {
    setToolTab('inspector');
    setToolsOpen(true);
  }
  async function togglePlaytest() {
    if (!game || playPending) return;
    const starting = preview?.gameId !== game.id;
    const tab = starting ? window.open('about:blank', '_blank') : null;
    if (tab) {
      tab.opener = null;
      tab.document.title = 'Starting playtest';
      tab.document.body.textContent = 'Starting playtest…';
    }
    setPlayPending(true);
    setPlayError('');
    try {
      if (preview) {
        await studioPost('stop-playtest', { gameId: preview.gameId });
        setPreview(undefined);
        if (!starting) return;
      }
      const result = await studioPost('playtest', { gameId: game.id });
      const { url } = await result.json() as { url: string };
      setPreview({ gameId: game.id, url });
      if (tab && !tab.closed) {
        tab.location.replace(url);
      }
    } catch (error) {
      tab?.close();
      setPlayError(error instanceof Error ? error.message : 'Playtest failed.');
    } finally {
      setPlayPending(false);
    }
  }
  return (
    <main className="studio" onDragStart={(event) => event.preventDefault()}>
      <Tabs.Root className="studio-shell" value={sceneView} data-slot="tabs"
        onValueChange={(value) => { if (value === 'canvas' || value === 'flow') setSceneView(value); }}>
      <header className="masthead">
        <div className="masthead-brand">
          <Button variant="ghost" size="icon" aria-controls="workspace-sidebar" aria-expanded={navigationOpen}
            aria-label="Toggle workspace sidebar" onClick={() => setNavigationOpen((value) => !value)}><PanelLeft /></Button>
          <h1>AIGDK Studio</h1>
          <Button variant="outline" onClick={() => setProjectsOpen(true)}><FolderOpen /> Projects</Button>
        </div>
        <div className="editor-tabs">
        {game?.scenes && <Tabs.List aria-label="Scene workspace view" className="view-tabs" data-slot="tabs-list">
          <Tabs.Tab value="canvas" data-slot="tabs-trigger" onClick={() => setTab('Scenes')}><Image aria-hidden="true" size={15} /> Canvas</Tabs.Tab>
          <Tabs.Tab value="flow" data-slot="tabs-trigger" onClick={() => setTab('Scenes')}><GitFork aria-hidden="true" size={15} /> Flow</Tabs.Tab>
        </Tabs.List>}
        {game && <div className="playtest-control">
          <Button variant="outline" disabled={playPending} onClick={() => void togglePlaytest()}>
            {preview?.gameId === game.id ? <Square /> : <Play />}
            {playPending ? 'Working…' : preview?.gameId === game.id ? 'Stop playtest' : 'Playtest'}
          </Button>
          {preview?.gameId === game.id && <a className="preview-link" href={preview.url} target="_blank" rel="noopener noreferrer"
            aria-label="Open playtest tab" title="Open playtest tab"><ExternalLink size={15} aria-hidden="true" /></a>}
          {playError && <p className="playtest-error problem" role="alert">{playError}</p>}
        </div>}
        </div>
        <div className="masthead-actions">
          {game && <Button variant="ghost" size="icon" aria-controls="studio-tools" aria-label="Toggle Inspector and Codex panel"
            aria-expanded={toolsOpen} onClick={() => setToolsOpen((value) => !value)}><PanelRight aria-hidden="true" /></Button>}
          <Button variant="ghost" size="icon" aria-label="Refresh workspace"
            onClick={() => setRefresh((current) => current + 1)}><RefreshCw aria-hidden="true" /></Button>
          <AppearanceMenu />
        </div>
      </header>
      <StudioDialog open={projectsOpen} onOpenChange={setProjectsOpen} title="Open project">
        <div className="project-list">
          {snapshot?.games.map((entry) => <Button key={entry.id} variant={entry.id === pickerValue ? 'default' : 'outline'}
            aria-current={entry.id === pickerValue ? 'true' : undefined} onClick={() => chooseGame(entry.id)}>
            <FolderOpen /><span>{entry.title}</span><code>{entry.id}</code>
          </Button>)}
          {!snapshot?.games.length && <p className="notice">No projects found.</p>}
        </div>
      </StudioDialog>

      <div className="studio-layout" data-has-tools={!!game} data-tools-open={toolsOpen} data-navigation-open={navigationOpen}>
      <aside id="workspace-sidebar" className="workspace-sidebar" aria-label="Workspace sidebar" data-expanded={navigationOpen}>
        {game && <p className="project-name" title={game.title}>{game.title}</p>}
        {selected && <nav className="workspace-views" aria-label="Studio views">
          {tabs.map((view) => {
            const Icon = viewIcons[view];
            return <button type="button" key={view} aria-current={tab === view ? 'page' : undefined}
              aria-label={view} title={view} onClick={() => setTab(view)}>
              <Icon aria-hidden="true" size={15} /><span>{view}</span>
              {view === 'Checks' && !!game?.diagnostics.length && <span className="check-count">{game.diagnostics.length}</span>}
            </button>;
          })}
        </nav>}
        {navigationOpen && tab === 'Assets' && game?.assets && <AssetNavigator key={game.id}
          assets={game.assets} selected={asset && { id: asset.id, path: assetPath }} choose={chooseAsset} />}
        {navigationOpen && tab === 'Scenes' && game?.scenes && <SceneNavigator key={game.id} scenes={game.scenes}
          selected={scene?.id} onSelect={(id) => {
            chooseScene(id);
            setTab('Scenes');
            setSceneView('canvas');
          }} />}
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
                {tab === 'Assets' && <Assets game={game} refresh={refresh} asset={asset} path={assetPath} />}
                {tab === 'Scenes' && <div className="scene-workspace">
                  {game.scenes ? <>
                    <Tabs.Panel value="canvas" className="scene-tab-panel" data-slot="tabs-content" keepMounted>
                      {scene ? <HotspotEditor key={`${scene.id}:${scene.references.map(({ assetId }) => assetId).join(',')}`}
                        game={game} scene={scene} selected={hotspotId}
                        inspectorTarget={inspectorTarget} showInspector={showInspector}
                        prepareDrawing={() => {
                          setSceneView('canvas');
                          setToolTab('inspector');
                          if (window.matchMedia('(max-width: 1049px)').matches) setToolsOpen(false);
                          else setToolsOpen(true);
                        }}
                        choose={(id) => { chooseScene(scene.id, id); if (id) showInspector(); }}
                        onSave={(scenes) => acceptSavedScenes(game.id, scenes)} />
                        : <p className="notice">Add a scene in Flow to open its canvas.</p>}
                    </Tabs.Panel>
                    <Tabs.Panel value="flow" className="scene-tab-panel flow-panel" data-slot="tabs-content">
                      <Suspense fallback={<p className="notice">Loading scene flow…</p>}>
                        <SceneGraph gameId={game.id} scenes={game.scenes} selected={scene?.id}
                          choose={(sceneId, hotspot) => { chooseScene(sceneId, hotspot); if (hotspot) showInspector(); }}
                          onSave={(scenes) => acceptSavedScenes(game.id, scenes)} openCanvas={() => setSceneView('canvas')} />
                      </Suspense>
                    </Tabs.Panel>
                  </> : <p className="notice">{game.scenes ? 'No scenes yet.' : 'The scene manifest has errors. See Checks for details.'}</p>}
                </div>}
                {tab === 'Checks' && <Checks game={game} />}
              </section>
            ) : <p className="notice" role="status">Loading game…</p>}
          </>
        )}
      </section>
      {game && <aside id="studio-tools" className="tools-sidebar" aria-label="Inspector and Codex" data-expanded={toolsOpen}>
        <Tabs.Root className="tools-layout" value={toolTab} orientation={toolsOpen ? 'horizontal' : 'vertical'}
          onValueChange={(value) => {
            if (value === 'inspector' || value === 'codex') { setToolTab(value); setToolsOpen(true); }
          }}>
          <Tabs.List aria-label="Tool panel" className="tool-tabs">
            <Tabs.Tab value="inspector" aria-label="Inspector" title="Inspector" onClick={() => setToolsOpen(true)}>
              <SlidersHorizontal size={15} aria-hidden="true" /><span>Inspector</span>
            </Tabs.Tab>
            <Tabs.Tab value="codex" aria-label="Codex" title="Codex" onClick={() => setToolsOpen(true)}>
              <MessageSquare size={15} aria-hidden="true" /><span>Codex</span>
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="inspector" className="tools-inspector tool-body" keepMounted>
            <div ref={setInspectorTarget} />
            {tab === 'Scenes' && scene && <details className="scene-details"><summary>Scene contents</summary>
              <dl className="facts">
                <div><dt>Entrances</dt><dd>{scene.entrances.map(({ label }) => label).join(', ') || 'None'}</dd></div>
                <div><dt>Props</dt><dd>{scene.props.map(({ label }) => label).join(', ') || 'None'}</dd></div>
                <div><dt>Hotspots</dt><dd>{scene.hotspots.length ? <ul>{scene.hotspots.map(({ id, label }) =>
                  <li key={id}><button type="button" className="record-link" onClick={() => chooseScene(scene.id, id)}>{label}</button></li>)}</ul> : 'None'}</dd></div>
                <div><dt>References</dt><dd>{scene.references.length ? <ul>{scene.references.map(({ assetId }, index) =>
                  <li key={`${assetId}:${index}`}><button type="button" className="record-link" onClick={() => {
                    chooseScene(scene.id);
                    setReference({ sceneId: scene.id, index });
                  }}>{assetId}</button></li>)}</ul> : 'None'}</dd></div>
              </dl>
            </details>}
            {tab === 'Scenes' && scene ? <SceneInspector key={`${game.id}/${scene.id}`} game={game} scene={scene}
              referenceIndex={reference?.sceneId === scene.id ? reference.index : undefined}
              onSave={(scenes) => { acceptSavedScenes(game.id, scenes); setReference(undefined); }} />
              : <p className="notice">Select a scene or hotspot to inspect it.</p>}
          </Tabs.Panel>
          <Tabs.Panel value="codex" className="tool-body tools-chat" keepMounted>
            <StudioChat key={game.id} game={game}
              selection={tab === 'Scenes' && scene ? { sceneId: scene.id, ...(hotspotId ? { hotspotId } : {}) } : {}}
              onChange={() => setRefresh((current) => current + 1)} />
          </Tabs.Panel>
        </Tabs.Root>
      </aside>}
      </div>
      </Tabs.Root>
    </main>
  );

  function acceptSavedScenes(gameId: string, scenes: SceneManifest) {
    setSnapshot((current) => current?.selected?.id === gameId
      ? { ...current, selected: { ...current.selected, scenes } } : current);
    setRefresh((current) => current + 1);
  }
}


function Overview({ game }: { game: GameInspection }) {
  return (
    <>
      <header className="game-heading">
        <h2>{game.title}</h2>
        <code>games/{game.id}/</code>
      </header>
      <dl className="facts">
        <div><dt>Schema version</dt><dd>{game.game?.schemaVersion ?? 'Unavailable'}</dd></div>
        <div><dt>Asset records</dt><dd>{game.assets?.length ?? 'Unavailable'}</dd></div>
        <div><dt>Scenes</dt><dd>{game.scenes?.length ?? 'Unavailable'}</dd></div>
        <div><dt>Validation</dt><dd><CheckStatus count={game.diagnostics.length} /></dd></div>
      </dl>
    </>
  );
}

function Assets({ game, refresh, asset, path }: {
  game: GameInspection; refresh: number; asset: Asset | undefined; path: string | undefined;
}) {
  if (!game.assets) return <p className="notice">The asset manifest has errors. See Checks for details.</p>;
  if (!game.assets.length) return <p className="notice">No asset records in <code>content/assets.json</code>.</p>;
  if (!asset) return <p className="notice">Choose an available asset from the sidebar.</p>;
  const query = new URLSearchParams({ refresh: String(refresh) });
  if (path) query.set('file', path);
  return (
    <article className="asset-detail">
      <header className="game-heading"><h2>{path?.split('/').at(-1) ?? asset.id}</h2>
        {path && <code>{path}</code>}
      </header>
      {path ? <Preview kind={asset.kind} url={`/api/studio/media/${game.id}/${asset.id}?${query}`} id={asset.id}
        key={`${asset.id}:${path}:${refresh}`} /> : <p className="notice">This asset has no registered files.</p>}
      <dl className="facts">
        <div><dt>Asset ID</dt><dd><code>{asset.id}</code></dd></div>
        <div><dt>Source</dt><dd>{asset.provenance.source}</dd></div>
        <div><dt>Usage rights</dt><dd>{asset.provenance.rights}</dd></div>
        {asset.runtime && <div><dt>Runtime file</dt><dd><code>{asset.runtime}</code></dd></div>}
        {!!asset.sourceFiles.length && <div><dt>Original files</dt><dd>
          <ul>{asset.sourceFiles.map((file, index) => <li key={`${file}:${index}`}><code>{file}</code></li>)}</ul>
        </dd></div>}
      </dl>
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

function Checks({ game }: { game: GameInspection }) {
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
