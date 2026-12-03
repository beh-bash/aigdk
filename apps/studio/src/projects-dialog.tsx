import { useState, type FormEvent, type ReactElement } from 'react';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import type { GameSummary } from './contracts.ts';
import { Button } from './button.tsx';
import { Input } from './form-controls.tsx';
import { Folder, Plus, Trash2 } from './studio-icons.tsx';
import { ErrorAlert, Spinner } from './studio-feedback.tsx';
import { StudioDialog } from './studio-dialog.tsx';
import { studioPost } from './studio-api.ts';
import { useStudio } from './studio-store.ts';

export function ProjectsDialog({ activeId, trigger }: { activeId: string; trigger?: ReactElement }) {
  const open = useStudio((state) => state.projectsOpen);
  const snapshot = useStudio((state) => state.snapshot);
  const loadError = useStudio((state) => state.error);
  const recentIds = useStudio((state) => state.recentProjects);
  const { setProjectsOpen, chooseGame, projectArchived, refreshWorkspace } = useStudio((state) => state.actions);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [archiving, setArchiving] = useState<GameSummary>();
  const [archivePath, setArchivePath] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const search = query.trim().toLowerCase();
  const projects = (snapshot?.games ?? []).filter(({ id, title }) =>
    id.includes(search) || title.toLowerCase().includes(search));
  const recent = recentIds.flatMap((id) => {
    const project = projects.find((entry) => entry.id === id);
    return project ? [project] : [];
  });
  const others = projects.filter(({ id }) => !recentIds.includes(id));

  function close(nextOpen: boolean) {
    if (pending) return;
    setProjectsOpen(nextOpen);
    if (!nextOpen) {
      setCreating(false);
      setArchiving(undefined);
      setQuery('');
      setArchivePath('');
      setError('');
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    setError('');
    setPending(true);
    try {
      const response = await studioPost('create-project', { gameId: fields.get('id'), title: fields.get('title') });
      const { id } = await response.json() as { id: string };
      setCreating(false);
      setQuery('');
      setArchivePath('');
      chooseGame(id);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not create the project.');
    } finally { setPending(false); }
  }

  async function archive() {
    if (pending || !archiving) return;
    setPending(true);
    setError('');
    try {
      const response = await studioPost('archive-project', { gameId: archiving.id });
      const { archive } = await response.json() as { archive: string };
      projectArchived(archiving.id);
      setArchivePath(archive);
      setArchiving(undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not move the project to trash.');
    } finally { setPending(false); }
  }

  function projectList(label: string, entries: GameSummary[]) {
    if (!entries.length) return null;
    return <section aria-label={label} className="grid gap-1">
      <h3 className="px-2 text-xs font-medium text-muted-foreground">{label}</h3>
      <ul className="grid gap-1">{entries.map((project) => <li key={project.id} className="flex items-center gap-1">
        <Button variant={project.id === activeId ? 'secondary' : 'ghost'}
          className="h-auto min-h-10 min-w-0 flex-1 justify-start text-left"
          aria-current={project.id === activeId ? 'true' : undefined}
          onClick={() => { close(false); chooseGame(project.id); }}>
          <Folder aria-hidden="true" />
          <span className="grid min-w-0 gap-0.5">
            <span className="truncate">{project.title}</span>
            <code className="truncate text-muted-foreground">{project.id}</code>
          </span>
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Move ${project.title} to trash`}
          title={`Move ${project.title} to trash`} onClick={() => { setError(''); setArchiving(project); }}>
          <Trash2 aria-hidden="true" />
        </Button>
      </li>)}</ul>
    </section>;
  }

  return <StudioDialog open={open} onOpenChange={close} title={creating ? 'New project' : 'Projects'}
    className="projects-dialog" {...(trigger && { trigger })}
    description={creating ? <>Run <code>pnpm install</code> in the workspace before playtesting a new project.</> : undefined}
    footer={creating && <>
      <Button variant="ghost" disabled={pending} onClick={() => { setError(''); setCreating(false); }}>Back</Button>
      <Button type="submit" form="new-project-form" disabled={pending}>
        {pending && <Spinner />}{pending ? 'Creating…' : 'Create project'}
      </Button>
    </>}>
    {creating ? <form id="new-project-form" onSubmit={(event) => void create(event)} className="grid gap-3">
      <label className="grid gap-1 text-xs font-medium">Project name<Input name="title" required maxLength={120} /></label>
      <label className="grid gap-1 text-xs font-medium">Project ID
        <Input name="id" required maxLength={64} pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" placeholder="my-game" />
      </label>
      {error && <ErrorAlert>{error}</ErrorAlert>}
    </form> : <div className="grid gap-3">
      <div className="flex items-center gap-2">
        <Input type="search" aria-label="Search projects" placeholder="Search projects" value={query} onChange={(event) => setQuery(event.target.value)} />
        <Button variant="outline" onClick={() => { setError(''); setCreating(true); }}><Plus aria-hidden="true" />New project</Button>
      </div>
      {archivePath && <p className="notice text-xs" role="status">Moved to <code>{archivePath}</code>.</p>}
      {loadError ? <ErrorAlert><span>{loadError}</span>
        <Button variant="ghost" size="xs" onClick={refreshWorkspace}>Retry</Button>
      </ErrorAlert> : !snapshot ? <p className="flex items-center gap-2 text-xs" role="status"><Spinner />Loading projects…</p> :
        !projects.length ? <p className="notice px-2 py-4">{search ? 'No matching projects.' : 'No projects yet.'}</p> : <>
          {projectList('Recent', recent)}
          {projectList(recent.length ? 'Other projects' : 'All projects', others)}
        </>}
    </div>}
    <AlertDialog.Root open={!!archiving} onOpenChange={(open) => {
      if (!open && !pending) { setArchiving(undefined); setError(''); }
    }}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="studio-backdrop" />
        <AlertDialog.Popup className="studio-dialog">
          <header><AlertDialog.Title className="text-sm font-semibold">Move {archiving?.title} to trash?</AlertDialog.Title></header>
          <div className="studio-dialog-body">
            <AlertDialog.Description className="text-xs text-muted-foreground">
              Studio moves the project files to the workspace’s <code>.aigdk-trash</code> folder. You can move them back to recover the project.
            </AlertDialog.Description>
            {error && <ErrorAlert className="mt-2">{error}</ErrorAlert>}
          </div>
          <footer className="studio-dialog-footer">
            <AlertDialog.Close render={<Button variant="ghost" disabled={pending} />}>Cancel</AlertDialog.Close>
            <Button variant="destructive" disabled={pending} onClick={() => void archive()}>
              {pending && <Spinner />}{pending ? 'Moving…' : 'Move to trash'}
            </Button>
          </footer>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  </StudioDialog>;
}
