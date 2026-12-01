import { BookOpen, Check, Palette, TriangleAlert } from './studio-icons.tsx';
import { Button, buttonVariants } from './button.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { Badge } from './studio-feedback.tsx';
import { projectSections, recordHref, type ProjectSection } from './studio-store.ts';
import type { GameInspection } from './contracts.ts';
import { ProjectVisualDirection } from './visual-direction.tsx';

const sectionIcons = { summary: BookOpen, 'visual-direction': Palette, validation: Check };

export function ProjectNavigator({ selected, onSelect }: {
  selected: ProjectSection;
  onSelect: (section: ProjectSection) => void;
}) {
  return <nav className="sidebar-navigator" aria-label="Project sections">
    <ul>
      {(Object.keys(projectSections) as ProjectSection[]).map((section) => {
        const Icon = sectionIcons[section];
        return <li key={section}>
          <Button variant="ghost" size="sm" className="sidebar-row" aria-current={selected === section ? 'page' : undefined}
            onClick={() => onSelect(section)}><Icon aria-hidden="true" /><span className="sidebar-label">{projectSections[section]}</span></Button>
        </li>;
      })}
    </ul>
  </nav>;
}

export function ProjectWorkspace({ game, section }: { game: GameInspection; section: ProjectSection }) {
  return <div className="project-workspace">
    {section === 'summary' && (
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
    )}
    <div className="h-full" hidden={section !== 'visual-direction'}>
      <ScrollArea className="view-scroll" horizontal={false}>
        <div className="view-scroll-content"><ProjectVisualDirection gameId={game.id} /></div>
      </ScrollArea>
    </div>
    {section === 'validation' && (
      <ScrollArea className="view-scroll" horizontal={false}>
        <section className="view-scroll-content" aria-label="Project validation">
          <Validation game={game} />
        </section>
      </ScrollArea>
    )}
  </div>;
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
