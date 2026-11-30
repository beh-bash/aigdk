import { Collapsible } from '@base-ui/react/collapsible';
import type { SceneManifest } from '@aigdk/schemas';
import { ChevronDown, ChevronRight, Copy, Folder, Image } from './studio-icons.tsx';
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
              {records.map((scene) => {
                const variants = showVariants ? scene.variants : undefined;
                const sceneSelected = selected === scene.id;
                const row = <Button variant="ghost" size="sm" className="justify-start" onClick={() => onSelect(scene.id)}
                  aria-current={sceneSelected && !variants?.length ? 'true' : undefined}>
                  <Image aria-hidden="true" size={14} /><span className="truncate">{scene.title}</span>
                </Button>;
                return <li key={scene.id}>{variants?.length ? <Collapsible.Root defaultOpen={sceneSelected}>
                  <div className="scene-variant-heading">
                    {row}
                    <Collapsible.Trigger className="scene-variant-toggle group/variants"
                      aria-label={`Variations for ${scene.title}`} title={`Variations for ${scene.title}`}>
                      <ChevronRight className="group-data-[panel-open]/variants:rotate-90" aria-hidden="true" size={14} />
                    </Collapsible.Trigger>
                  </div>
                  <Collapsible.Panel>
                    <ul className="scene-variants">
                      {[{ id: null, label: 'Default' }, ...variants].map(({ id, label }) => {
                        const Icon = id === null ? Image : Copy;
                        return <li key={id === null ? 'default' : `variant:${id}`}>
                          <Button variant="ghost" size="sm" className="justify-start" onClick={() => onSelect(scene.id, id)}
                            aria-current={sceneSelected && (selectedVariant ?? null) === id ? 'true' : undefined}>
                            <Icon aria-hidden="true" size={14} /><span className="truncate">{label}</span>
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
