import { create } from 'zustand';
import { fonts, type StudioFont } from './studio-fonts.ts';

export const modes = ['system', 'light', 'dark'] as const;
// Public options from the shadcn preset registry.
export const styles = ['vega', 'nova', 'maia', 'lyra', 'mira', 'luma', 'sera', 'rhea'] as const;
export const layouts = ['docked', 'islands'] as const;
export const baseColors = ['neutral', 'stone', 'zinc', 'mauve', 'olive', 'mist', 'taupe', 'neutral-oled', 'high-contrast'] as const;
export const themes = ['neutral', 'amber', 'blue', 'cyan', 'emerald', 'fuchsia', 'green', 'indigo', 'lime',
  'orange', 'pink', 'purple', 'red', 'rose', 'sky', 'teal', 'violet', 'yellow'] as const;
const storageKey = 'aigdk-studio-appearance';

export type Appearance = {
  mode: (typeof modes)[number];
  baseColor: (typeof baseColors)[number];
  theme: (typeof themes)[number];
  style: (typeof styles)[number];
  layout: (typeof layouts)[number];
  font: StudioFont;
  fontHeading: 'inherit' | StudioFont;
};

export const defaultAppearance: Readonly<Appearance> = {
  mode: 'system', baseColor: 'neutral', theme: 'neutral', style: 'nova', layout: 'islands',
  font: 'inter', fontHeading: 'inherit',
};

function readAppearance(): Appearance {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as (Partial<Appearance> & { palette?: string }) | null;
    return {
      mode: modes.find((mode) => mode === saved?.mode) ?? defaultAppearance.mode,
      style: styles.find((style) => style === saved?.style) ?? (String(saved?.style) === 'soft' ? 'maia' : defaultAppearance.style),
      layout: layouts.find((layout) => layout === saved?.layout) ?? defaultAppearance.layout,
      baseColor: baseColors.find((baseColor) => baseColor === saved?.baseColor) ?? defaultAppearance.baseColor,
      theme: themes.find((theme) => theme === (saved?.theme ?? saved?.palette)) ?? defaultAppearance.theme,
      font: (Object.keys(fonts) as StudioFont[]).find((font) => font === saved?.font) ?? defaultAppearance.font,
      fontHeading: saved?.fontHeading === 'inherit' ? 'inherit'
        : (Object.keys(fonts) as StudioFont[]).find((font) => font === saved?.fontHeading) ?? defaultAppearance.fontHeading,
    };
  } catch { return defaultAppearance; }
}

export const useAppearance = create<{
  appearance: Appearance;
  updateAppearance: (appearance: Appearance) => void;
}>()((set) => ({
  appearance: readAppearance(),
  updateAppearance(appearance) {
    set({ appearance });
    try { localStorage.setItem(storageKey, JSON.stringify(appearance)); } catch {
      // Appearance still applies for this visit when storage is unavailable.
    }
  },
}));
