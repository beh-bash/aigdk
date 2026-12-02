import { create } from 'zustand';
import { fonts, type StudioFont } from './studio-fonts.ts';

export const modes = ['system', 'light', 'dark'] as const;
// Public options from the shadcn preset registry.
export const styles = ['vega', 'nova', 'maia', 'lyra', 'mira', 'luma', 'sera', 'rhea'] as const;
export const layouts = ['docked', 'islands'] as const;
export const baseColors = ['neutral', 'stone', 'zinc', 'mauve', 'olive', 'mist', 'taupe', 'neutral-oled', 'high-contrast'] as const;
export const themes = ['neutral', 'amber', 'blue', 'cyan', 'emerald', 'fuchsia', 'green', 'indigo', 'lime',
  'orange', 'pink', 'purple', 'red', 'rose', 'sky', 'teal', 'violet', 'yellow'] as const;
export const iconLibraries = {
  lucide: 'Lucide', hugeicons: 'Hugeicons', tabler: 'Tabler Icons', phosphor: 'Phosphor Icons', remixicon: 'Remix Icon',
} as const;

const storageKey = 'aigdk-studio-appearance';

export type IconLibrary = keyof typeof iconLibraries;
export type Appearance = {
  mode: (typeof modes)[number];
  baseColor: (typeof baseColors)[number];
  theme: (typeof themes)[number];
  style: (typeof styles)[number];
  layout: (typeof layouts)[number];
  iconLibrary: IconLibrary;
  font: StudioFont;
  fontHeading: 'inherit' | StudioFont;
};

const defaults: Appearance = {
  mode: 'system', baseColor: 'neutral', theme: 'neutral', style: 'nova', layout: 'islands', iconLibrary: 'lucide',
  font: 'inter', fontHeading: 'inherit',
};

function readAppearance(): Appearance {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as (Partial<Appearance> & { palette?: string }) | null;
    return {
      mode: modes.find((mode) => mode === saved?.mode) ?? defaults.mode,
      style: styles.find((style) => style === saved?.style) ?? (String(saved?.style) === 'soft' ? 'maia' : defaults.style),
      layout: layouts.find((layout) => layout === saved?.layout) ?? defaults.layout,
      baseColor: baseColors.find((baseColor) => baseColor === saved?.baseColor) ?? defaults.baseColor,
      theme: themes.find((theme) => theme === (saved?.theme ?? saved?.palette)) ?? defaults.theme,
      iconLibrary: (Object.keys(iconLibraries) as IconLibrary[]).find((library) => library === saved?.iconLibrary) ?? defaults.iconLibrary,
      font: (Object.keys(fonts) as StudioFont[]).find((font) => font === saved?.font) ?? defaults.font,
      fontHeading: saved?.fontHeading === 'inherit' ? 'inherit'
        : (Object.keys(fonts) as StudioFont[]).find((font) => font === saved?.fontHeading) ?? defaults.fontHeading,
    };
  } catch { return defaults; }
}

export const useAppearance = create<{
  appearance: Appearance;
  preview?: Partial<Appearance> | undefined;
  previewAppearance: (preview?: Partial<Appearance>) => void;
  updateAppearance: (change: Partial<Appearance>) => void;
  resetAppearance: () => void;
}>()((set, get) => ({
  appearance: readAppearance(),
  previewAppearance: (preview) => set({ preview }),
  updateAppearance(change) {
    const appearance = { ...get().appearance, ...change };
    set({ appearance, preview: undefined });
    try { localStorage.setItem(storageKey, JSON.stringify(appearance)); } catch {
      // Appearance still applies for this visit when storage is unavailable.
    }
  },
  resetAppearance() {
    get().updateAppearance(defaults);
  },
}));
