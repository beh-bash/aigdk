import { useState, type ReactNode } from 'react';
import { Input } from './form-controls.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { Search } from './studio-icons.tsx';

export function SidebarSearch({ label, children }: { label: string; children: (query: string) => ReactNode }) {
  const [search, setSearch] = useState('');
  return <div className="sidebar-search">
    <div className="relative mx-2 my-2 shrink-0">
      <Search aria-hidden="true" size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" aria-label={label} placeholder={label} className="ps-8" value={search}
        onChange={(event) => setSearch(event.currentTarget.value)} />
    </div>
    <ScrollArea className="sidebar-scroll" horizontal={false} viewport={{ 'aria-label': 'Search results' }}>
      {children(search.trim().toLocaleLowerCase())}
    </ScrollArea>
  </div>;
}
