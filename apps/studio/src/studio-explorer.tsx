import { useState, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { BookOpen, ChevronRight, Globe, LayoutPanelLeft, MediaLibrary, Search } from './studio-icons.tsx';
import { Button } from './button.tsx';
import { Input } from './form-controls.tsx';

const sections = { Scenes: LayoutPanelLeft, World: Globe, Story: BookOpen, Assets: MediaLibrary };
type Section = keyof typeof sections;
const categories = Object.keys(sections) as Section[];

export function StudioExplorer({ children }: { children: (section: Section, query: string) => ReactNode }) {
  const [filter, setFilter] = useState<Section | 'All'>('All');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Section[]>(['Scenes']);
  const query = search.trim().toLocaleLowerCase();
  return <div aria-label="Game Explorer">
    <div className="grid gap-2 px-2 pt-2">
      <div className="relative">
        <Search aria-hidden="true" size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" aria-label="Search Explorer" placeholder="Search Explorer" className="ps-8" value={search}
          onChange={(event) => setSearch(event.currentTarget.value)} />
      </div>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Explorer filters">
        {(['All', ...categories] as const).map((category) =>
          <Button key={category} size="xs" variant={filter === category ? 'secondary' : 'ghost'}
            aria-pressed={filter === category} onClick={() => setFilter(category)}>{category}</Button>)}
      </div>
    </div>
    <div className="sidebar-navigator explorer-sections">
      {categories.map((category) => {
        const Icon = sections[category];
        const visible = filter === 'All' || filter === category;
        const expanded = filter === category || !!query || open.includes(category);
        return <Collapsible.Root key={category} open={expanded} hidden={!visible} onOpenChange={(next) => {
          if (filter === category || query) return;
          setOpen((current) => next ? [...current, category] : current.filter((item) => item !== category));
        }}>
          {filter === 'All' && <Collapsible.Trigger className="sidebar-row sidebar-group">
            <ChevronRight className="sidebar-chevron" aria-hidden="true" /><Icon aria-hidden="true" />
            <span className="sidebar-label">{category}</span>
          </Collapsible.Trigger>}
          <Collapsible.Panel keepMounted>{children(category, query)}</Collapsible.Panel>
        </Collapsible.Root>;
      })}
    </div>
  </div>;
}
