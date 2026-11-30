import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { RecordLink, SceneManifest } from '@aigdk/schemas';
import type { GameInspection, StudioWorkspace } from './contracts.ts';
import './styles.css';

const tabs = ['Overview', 'Assets', 'Scenes', 'Checks'] as const;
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
  const [tab, setTab] = useState<Tab>(target ? target.kind === 'asset' ? 'Assets' : 'Scenes' : 'Overview');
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
    for (const key of ['asset', 'scene', 'hotspot']) url.searchParams.delete(key);
    window.history.replaceState(null, '', url);
    setTarget(null);
    setRequested(id);
  }

  const selected = snapshot?.selected;
  const pickerValue = snapshot?.games.some((game) => game.id === requested) ? requested : selected?.id ?? '';
  const game = pickerValue === selected?.id ? selected : null;
  return (
    <main className="studio mx-auto w-full max-w-xl">
      <header className="masthead">
        <h1>AIGDK Studio</h1>
        <button className="quiet-button" type="button" onClick={() => setRefresh((current) => current + 1)}>
          Refresh
        </button>
      </header>

      <section className="workspace" aria-label="Workspace">
        {(!snapshot || snapshot.games.length > 0) && <div className="picker">
          <label className="field">
            <span id="game-picker-label">Game</span>
            <select aria-labelledby="game-picker-label" value={pickerValue}
              onChange={(event) => chooseGame(event.target.value)} disabled={!snapshot?.games.length}>
              {!snapshot && <option value="">Loading games…</option>}
              {snapshot?.games.map((entry) => <option key={entry.id} value={entry.id}>
                {entry.title === entry.id ? entry.id : `${entry.title} (${entry.id})`}
              </option>)}
            </select>
          </label>
        </div>}

        {error && <p className="notice problem" role="alert">{error}</p>}
        {snapshot && !snapshot.games.length && (
          <section className="empty">
            <h2>No games yet</h2>
            <p>Type <code>start</code> in the AIGDK chat and choose New game.</p>
          </section>
        )}

        {selected && (
          <>
            <nav className="tabs" aria-label="Studio views">
              {tabs.map((view) => <button type="button" key={view} aria-pressed={tab === view}
                onClick={() => setTab(view)}>{view}</button>)}
            </nav>
            {game ? (
              <section className="view" aria-label={tab} key={game.id}>
                {tab === 'Overview' && <Overview game={game} />}
                {tab === 'Assets' && <Assets game={game} refresh={refresh}
                  focused={game.id === requested && target?.kind === 'asset' ? target.assetId : undefined} />}
                {tab === 'Scenes' && <Scenes game={game}
                  focused={game.id === requested && target?.kind !== 'asset' ? target : null} />}
                {tab === 'Checks' && <Checks game={game} />}
              </section>
            ) : <p className="notice" role="status">Loading game…</p>}
          </>
        )}
      </section>
    </main>
  );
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

function Assets({ game, refresh, focused }: { game: GameInspection; refresh: number; focused: string | undefined }) {
  if (!game.assets) return <p className="notice">The asset manifest has errors. See Checks for details.</p>;
  if (!game.assets.length) return <p className="notice">No asset records in <code>content/assets.json</code>.</p>;
  return (
    <>
      {focused && !game.assets.some(({ id }) => id === focused) && <p className="notice">That asset is unavailable.</p>}
      <ul className="asset-list">
        {game.assets.map((asset) => <AssetRow key={asset.id} asset={asset} gameId={game.id}
          refresh={refresh} focused={asset.id === focused} />)}
      </ul>
    </>
  );
}

function AssetRow({ asset, gameId, refresh, focused }: { asset: Asset; gameId: string; refresh: number; focused: boolean }) {
  const [open, setOpen] = useState(focused);
  const summary = useRef<HTMLElement>(null);
  useEffect(() => { if (focused) summary.current?.focus(); }, [focused]);
  return (
    <li>
      <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary ref={summary}>
          <span>{asset.id}</span>
          <span className="asset-kind">{asset.kind}</span>
        </summary>
        <div className="asset-detail">
          {open && asset.runtime && <Preview kind={asset.kind}
            url={`/api/studio/media/${gameId}/${asset.id}?refresh=${refresh}`} id={asset.id}
            key={`${asset.runtime}:${refresh}`} />}
          <dl className="facts">
            <div><dt>Source</dt><dd>{asset.provenance.source}</dd></div>
            <div><dt>Usage rights</dt><dd>{asset.provenance.rights}</dd></div>
            {asset.runtime && <div><dt>Runtime file</dt><dd><code>{asset.runtime}</code></dd></div>}
            {!!asset.sourceFiles.length && <div><dt>Original files</dt><dd>
              <ul>{asset.sourceFiles.map((path, index) => <li key={`${path}:${index}`}><code>{path}</code></li>)}</ul>
            </dd></div>}
          </dl>
        </div>
      </details>
    </li>
  );
}

function Scenes({ game, focused }: { game: GameInspection; focused: Exclude<RecordLink, { kind: 'asset' }> | null }) {
  if (!game.scenes) return <p className="notice">The scene manifest has errors. See Checks for details.</p>;
  if (!game.scenes.length) return <p className="notice">No scene records in <code>content/scenes.json</code>.</p>;
  return (
    <ul className="asset-list">
      {game.scenes.map((scene) => <SceneRow key={scene.id} scene={scene} gameId={game.id}
        focused={scene.id === focused?.sceneId ? focused : null} />)}
    </ul>
  );
}

function SceneRow({ scene, gameId, focused }: {
  scene: SceneManifest[number];
  gameId: string;
  focused: Exclude<RecordLink, { kind: 'asset' }> | null;
}) {
  const summary = useRef<HTMLElement>(null);
  const hotspot = useRef<HTMLLIElement>(null);
  useEffect(() => { if (focused) (hotspot.current ?? summary.current)?.focus(); }, [focused]);
  return (
    <li>
      <details open={!!focused}>
        <summary ref={summary}><span>{scene.title}</span><code className="asset-kind">{scene.id}</code></summary>
        <div className="asset-detail space-y-3">
          <p>{scene.summary}</p>
          {!!scene.entrances.length && <div><h3>Entrances</h3>
            <ul>{scene.entrances.map((entry) => <li key={entry.id}>{entry.label}</li>)}</ul>
          </div>}
          {!!scene.props.length && <div><h3>Props</h3>
            <ul>{scene.props.map((prop) => <li key={prop.id}>{prop.label}</li>)}</ul>
          </div>}
          {!!scene.references.length && <div><h3>Asset references</h3>
            <ul>{scene.references.map(({ assetId, role }, index) => <li key={`${assetId}:${index}`}>
              <a className="record-link" href={recordHref(gameId, { kind: 'asset', assetId })}>{assetId}</a> · {role}
            </li>)}</ul>
          </div>}
          {!!scene.hotspots.length && <div><h3>Hotspots</h3>
            <ul>{scene.hotspots.map(({ id, label, bounds }) => <li key={id} tabIndex={-1}
              ref={focused?.kind === 'hotspot' && focused.hotspotId === id ? hotspot : undefined}>
              {label} <code>{id} ({bounds.x}, {bounds.y}, {bounds.width}, {bounds.height})</code>
            </li>)}</ul>
          </div>}
        </div>
      </details>
    </li>
  );
}

function Preview({ kind, url, id }: { kind: Asset['kind']; url: string; id: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="notice">Runtime preview unavailable.</p>;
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
