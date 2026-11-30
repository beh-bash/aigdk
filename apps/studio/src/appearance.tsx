import { useEffect, useState } from 'react';
import { Tabs } from '@base-ui/react/tabs';
import { PanelsTopLeft, Palette, Settings } from 'lucide-react';
import { modes, palettes, styles, useAppearance } from './appearance-store.ts';
import { Button } from './button.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { StudioDialog } from './studio-dialog.tsx';

export function AppearanceMenu() {
  const appearance = useAppearance((state) => state.appearance);
  const updateAppearance = useAppearance((state) => state.updateAppearance);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    function apply() {
      root.dataset.theme = appearance.mode === 'system' ? (system.matches ? 'dark' : 'light') : appearance.mode;
      root.dataset.palette = appearance.palette;
      root.dataset.studioStyle = appearance.style;
    }
    apply();
    system.addEventListener('change', apply);
    return () => system.removeEventListener('change', apply);
  }, [appearance]);

  return (
    <StudioDialog open={open} onOpenChange={setOpen} title="Studio settings" className="settings-dialog"
      trigger={<Button variant="ghost" size="icon" aria-label="Settings" title="Settings"><Settings aria-hidden="true" /></Button>}>
      <Tabs.Root className="settings-layout" defaultValue="theme" orientation="vertical">
        <Tabs.List className="settings-tabs" aria-label="Settings sections">
          <Tabs.Tab value="theme"><Palette size={15} aria-hidden="true" /> Theme</Tabs.Tab>
          <Tabs.Tab value="interface"><PanelsTopLeft size={15} aria-hidden="true" /> Interface</Tabs.Tab>
        </Tabs.List>
        <ScrollArea className="settings-scroll" horizontal={false} viewport={{ 'aria-label': 'Settings content' }}>
          <Tabs.Panel value="interface" className="settings-fields">
            <div className="field"><label htmlFor="appearance-style">Style</label>
              <select id="appearance-style" value={appearance.style} onChange={(event) => {
                const style = styles.find((option) => option === event.target.value);
                if (style) updateAppearance({ style });
              }}>
                <option value="lyra">Lyra</option>
                <option value="soft">Soft</option>
              </select>
            </div>
          </Tabs.Panel>
          <Tabs.Panel value="theme" className="settings-fields">
            <div className="field"><label htmlFor="appearance-color">Color</label>
              <select id="appearance-color" value={appearance.palette} onChange={(event) => {
                const palette = palettes.find((option) => option === event.target.value);
                if (palette) updateAppearance({ palette });
              }}>
                {palettes.map((palette) => <option key={palette} value={palette}>{capitalize(palette)}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="appearance-mode">Mode</label>
              <select id="appearance-mode" value={appearance.mode} onChange={(event) => {
                const mode = modes.find((option) => option === event.target.value);
                if (mode) updateAppearance({ mode });
              }}>
                {modes.map((mode) => <option key={mode} value={mode}>{capitalize(mode)}</option>)}
              </select>
            </div>
          </Tabs.Panel>
        </ScrollArea>
      </Tabs.Root>
    </StudioDialog>
  );
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
