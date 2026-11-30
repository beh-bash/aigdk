import { useEffect, useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Palette } from 'lucide-react';
import { Button } from './button.tsx';

const modes = ['system', 'light', 'dark'] as const;
const palettes = ['neutral', 'slate', 'blue', 'violet'] as const;
const styles = ['lyra', 'soft'] as const;
const storageKey = 'aigdk-studio-appearance';

type Appearance = {
  mode: (typeof modes)[number];
  palette: (typeof palettes)[number];
  style: (typeof styles)[number];
};

function readAppearance(): Appearance {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Partial<Appearance> | null;
    return {
      mode: saved?.mode && modes.includes(saved.mode) ? saved.mode : 'system',
      palette: saved?.palette && palettes.includes(saved.palette) ? saved.palette : 'neutral',
      style: saved?.style && styles.includes(saved.style) ? saved.style : 'lyra',
    };
  } catch {
    return { mode: 'system', palette: 'neutral', style: 'lyra' };
  }
}

export function AppearanceMenu() {
  const [appearance, setAppearance] = useState(readAppearance);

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
    try {
      localStorage.setItem(storageKey, JSON.stringify(appearance));
    } catch {
      // Appearance still applies for this visit when storage is unavailable.
    }
    return () => system.removeEventListener('change', apply);
  }, [appearance]);

  return (
    <Popover.Root>
      <Popover.Trigger data-slot="popover-trigger" render={<Button variant="ghost" size="icon" />}>
        <Palette aria-hidden="true" /><span className="sr-only">Settings</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="end" sideOffset={8} className="appearance-positioner">
          <Popover.Popup data-slot="popover-content" className="appearance-popover">
            <Popover.Title>Studio settings</Popover.Title>
            <div className="field"><label htmlFor="appearance-style">Style</label>
              <select id="appearance-style" value={appearance.style} onChange={(event) => {
                const style = styles.find((option) => option === event.target.value);
                if (style) setAppearance({ ...appearance, style });
              }}>
                <option value="lyra">Lyra</option>
                <option value="soft">Soft</option>
              </select>
            </div>
            <div className="field"><label htmlFor="appearance-color">Color</label>
              <select id="appearance-color" value={appearance.palette} onChange={(event) => {
                const palette = palettes.find((option) => option === event.target.value);
                if (palette) setAppearance({ ...appearance, palette });
              }}>
                {palettes.map((palette) => <option key={palette} value={palette}>{capitalize(palette)}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="appearance-mode">Mode</label>
              <select id="appearance-mode" value={appearance.mode} onChange={(event) => {
                const mode = modes.find((option) => option === event.target.value);
                if (mode) setAppearance({ ...appearance, mode });
              }}>
                {modes.map((mode) => <option key={mode} value={mode}>{capitalize(mode)}</option>)}
              </select>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
