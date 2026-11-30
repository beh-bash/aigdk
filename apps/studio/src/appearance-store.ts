import { create } from 'zustand';

export const modes = ['system', 'light', 'dark'] as const;
export const palettes = ['neutral', 'slate', 'blue', 'violet'] as const;
export const styles = ['lyra', 'soft'] as const;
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

export const useAppearance = create<{
  appearance: Appearance;
  updateAppearance: (change: Partial<Appearance>) => void;
}>()((set, get) => ({
  appearance: readAppearance(),
  updateAppearance(change) {
    const appearance = { ...get().appearance, ...change };
    set({ appearance });
    try {
      localStorage.setItem(storageKey, JSON.stringify(appearance));
    } catch {
      // Appearance still applies for this visit when storage is unavailable.
    }
  },
}));
