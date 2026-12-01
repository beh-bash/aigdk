import { Tabs } from '@base-ui/react/tabs';
import { Check, TriangleAlert } from './studio-icons.tsx';
import { buttonVariants } from './button.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { Badge } from './studio-feedback.tsx';
import { recordHref } from './studio-store.ts';
import type { GameInspection } from './contracts.ts';
import { ProjectVisualDirection } from './visual-direction.tsx';

export function ProjectWorkspace({ game }: { game: GameInspection }) {
  return <Tabs.Root defaultValue="summary" className="project-workspace">
    <Tabs.List className="tool-tabs flex-wrap" aria-label="Project views">
      <Tabs.Tab value="summary">Summary</Tabs.Tab>
      <Tabs.Tab value="visual-direction">Visual direction</Tabs.Tab>
      <Tabs.Tab value="validation">Validation</Tabs.Tab>
    </Tabs.List>
    <Tabs.Panel value="summary" className="min-h-0">
      <ScrollArea className="view-scroll" horizontal={false}>
        <div className="view-scroll-content">
          <header className="game-heading"><h2>{game.title}</h2></header>
          <dl className="facts">
            <div><dt>Project ID</dt><dd><code>{game.id}</code></dd></div>
            <div><dt>Folder</dt><dd><code>games/{game.id}/</code></dd></div>
            <div><dt>Schema version</dt><dd>{game.game?.schemaVersion ?? 'Unavailable'}</dd></div>
            <div><dt>Scenes</dt><dd>{game.scenes?.length ?? 'Unavailable'}</dd></div>
            <div><dt>Asset records</dt><dd>{game.assets?.length ?? 'Unavailable'}</dd></div>
            <div><dt>World and story records</dt><dd>{game.catalog?.length ?? 'Unavailable'}</dd></div>
          </dl>
        </div>
      </ScrollArea>
    </Tabs.Panel>
    <Tabs.Panel value="visual-direction" className="min-h-0" keepMounted>
      <ScrollArea className="view-scroll" horizontal={false}>
        <div className="view-scroll-content"><ProjectVisualDirection gameId={game.id} /></div>
      </ScrollArea>
    </Tabs.Panel>
    <Tabs.Panel value="validation" className="min-h-0">
      <ScrollArea className="view-scroll" horizontal={false}>
        <section className="view-scroll-content" aria-label="Project validation">
          <Validation game={game} />
        </section>
      </ScrollArea>
    </Tabs.Panel>
  </Tabs.Root>;
}

function Validation({ game }: { game: GameInspection }) {
  const count = game.diagnostics.length;
  return <>
    <header className="checks-heading">
      <h2>Validation</h2>
      <Badge variant={count ? 'destructive' : 'secondary'}>
        {count ? <TriangleAlert aria-hidden="true" /> : <Check aria-hidden="true" />}
        {count ? `${count} ${count === 1 ? 'issue' : 'issues'}` : 'Passed'}
      </Badge>
    </header>
    {count ? <ul className="diagnostics">
      {game.diagnostics.map(({ message, target }, index) => <li key={`${index}:${message}`}>
        {message}
        {target && <a className={buttonVariants({ variant: 'link', size: 'xs', className: 'w-fit px-0' })}
          href={recordHref(game.id, target)}>Open {target.kind}</a>}
      </li>)}
    </ul> : <p className="notice">Manifests and asset references are valid.</p>}
  </>;
}
