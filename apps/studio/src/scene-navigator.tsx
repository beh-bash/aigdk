import { Collapsible } from '@base-ui/react/collapsible';
import type { SceneManifest } from '@aigdk/schemas';
import { ChevronRight, Copy, Folder, Image } from './studio-icons.tsx';
import { Button } from './button.tsx';

export function SceneNavigator({ scenes, selected, showVariants, selectedVariant, onSelect }: {
  scenes: SceneManifest;
  selected: string | undefined;
  showVariants: boolean;
  selectedVariant: string | undefined;
  onSelect: (id: string, variant?: string | null) => void;
}) {
  const groups = new Map<string | undefined, SceneManifest>();
  for (const scene of scenes) {
    const group = groups.get(scene.group);
    if (group) group.push(scene);
    else groups.set(scene.group, [scene]);
  }
  if (!scenes.length) return <p className="rail-empty notice">No scenes yet.</p>;
  return (
    <nav className="sidebar-navigator" aria-label="Scene navigator">
      {Array.from(groups, ([name, records]) => (
        <Collapsible.Root key={name === undefined ? 'ungrouped' : `group:${name}`} defaultOpen data-slot="collapsible">
          <Collapsible.Trigger className="sidebar-row sidebar-group" data-slot="collapsible-trigger">
            <ChevronRight className="sidebar-chevron" aria-hidden="true" />
            <Folder aria-hidden="true" />
            <span className="sidebar-label" title={name}>{name ?? (groups.size === 1 ? 'All scenes' : 'Ungrouped')}</span>
            <span className="sidebar-count">{records.length}</span>
          </Collapsible.Trigger>
          <Collapsible.Panel data-slot="collapsible-content">
            <ul className="sidebar-branch">
              {records.map((scene) => {
                const variants = showVariants ? scene.variants : undefined;
                const sceneSelected = selected === scene.id;
                const row = <Button variant="ghost" size="sm" className="sidebar-row" title={scene.title} onClick={() => onSelect(scene.id)}
                  aria-current={sceneSelected && !variants?.length ? 'true' : undefined}>
                  <Image aria-hidden="true" /><span className="sidebar-label">{scene.title}</span>
                </Button>;
                return <li key={scene.id}>{variants?.length ? <Collapsible.Root defaultOpen={sceneSelected}>
                  <div className="scene-variant-heading">
                    {row}
                    <Collapsible.Trigger className="sidebar-row scene-variant-toggle"
                      aria-label={`Variations for ${scene.title}`} title={`Variations for ${scene.title}`}>
                      <ChevronRight className="sidebar-chevron" aria-hidden="true" />
                    </Collapsible.Trigger>
                  </div>
                  <Collapsible.Panel>
                    <ul className="sidebar-branch">
                      {[{ id: null, label: 'Default' }, ...variants].map(({ id, label }) => {
                        const Icon = id === null ? Image : Copy;
                        return <li key={id === null ? 'default' : `variant:${id}`}>
                          <Button variant="ghost" size="sm" className="sidebar-row" title={label} onClick={() => onSelect(scene.id, id)}
                            aria-current={sceneSelected && (selectedVariant ?? null) === id ? 'true' : undefined}>
                            <Icon aria-hidden="true" /><span className="sidebar-label">{label}</span>
                          </Button>
                        </li>;
                      })}
                    </ul>
                  </Collapsible.Panel>
                </Collapsible.Root> : row}</li>;
              })}
            </ul>
          </Collapsible.Panel>
        </Collapsible.Root>
      ))}
    </nav>
  );
}
