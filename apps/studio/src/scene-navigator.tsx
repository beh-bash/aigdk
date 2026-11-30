import { Collapsible } from '@base-ui/react/collapsible';
import type { SceneManifest } from '@aigdk/schemas';
import { ChevronDown, Folder, Image } from './studio-icons.tsx';
import { Button } from './button.tsx';

export function SceneNavigator({ scenes, selected, onSelect }: {
  scenes: SceneManifest;
  selected: string | undefined;
  onSelect: (id: string) => void;
}) {
  const groups = new Map<string | undefined, SceneManifest>();
  for (const scene of scenes) {
    const group = groups.get(scene.group);
    if (group) group.push(scene);
    else groups.set(scene.group, [scene]);
  }
  if (!scenes.length) return <p className="rail-empty notice">No scenes yet.</p>;
  return (
    <nav className="scene-navigator" aria-label="Scene navigator">
      {Array.from(groups, ([name, records]) => (
        <Collapsible.Root key={name === undefined ? 'ungrouped' : `group:${name}`} defaultOpen data-slot="collapsible">
          <Collapsible.Trigger className="scene-group" data-slot="collapsible-trigger">
            <ChevronDown className="group-chevron" aria-hidden="true" size={13} />
            <Folder aria-hidden="true" size={14} />
            <span>{name ?? (groups.size === 1 ? 'All scenes' : 'Ungrouped')}</span>
            <span className="scene-count">{records.length}</span>
          </Collapsible.Trigger>
          <Collapsible.Panel data-slot="collapsible-content">
            <ul className="scene-entries">
              {records.map((scene) => <li key={scene.id}>
                <Button variant="ghost" size="sm" className="justify-start" onClick={() => onSelect(scene.id)}
                  aria-current={selected === scene.id ? 'true' : undefined}>
                  <Image aria-hidden="true" size={14} /><span>{scene.title}</span>
                </Button>
              </li>)}
            </ul>
          </Collapsible.Panel>
        </Collapsible.Root>
      ))}
    </nav>
  );
}
