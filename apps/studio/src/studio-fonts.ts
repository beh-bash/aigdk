// Font families from the shadcn Create registry, served locally by Fontsource.
export const fonts = {
  inter: { label: 'Inter', family: '"Inter Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/inter') },
  'noto-sans': { label: 'Noto Sans', family: '"Noto Sans Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/noto-sans') },
  'nunito-sans': { label: 'Nunito Sans', family: '"Nunito Sans Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/nunito-sans') },
  figtree: { label: 'Figtree', family: '"Figtree Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/figtree') },
  roboto: { label: 'Roboto', family: '"Roboto Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/roboto') },
  raleway: { label: 'Raleway', family: '"Raleway Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/raleway') },
  'dm-sans': { label: 'DM Sans', family: '"DM Sans Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/dm-sans') },
  'public-sans': { label: 'Public Sans', family: '"Public Sans Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/public-sans') },
  outfit: { label: 'Outfit', family: '"Outfit Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/outfit') },
  'jetbrains-mono': { label: 'JetBrains Mono', family: '"JetBrains Mono Variable", Consolas, monospace', category: 'mono', load: () => import('@fontsource-variable/jetbrains-mono') },
  geist: { label: 'Geist', family: '"Geist Variable", "Segoe UI", sans-serif', category: 'sans' },
  'geist-mono': { label: 'Geist Mono', family: '"Geist Mono Variable", Consolas, monospace', category: 'mono', load: () => import('@fontsource-variable/geist-mono') },
  lora: { label: 'Lora', family: '"Lora Variable", Georgia, serif', category: 'serif', load: () => import('@fontsource-variable/lora') },
  merriweather: { label: 'Merriweather', family: '"Merriweather Variable", Georgia, serif', category: 'serif', load: () => import('@fontsource-variable/merriweather') },
  'playfair-display': { label: 'Playfair Display', family: '"Playfair Display Variable", Georgia, serif', category: 'serif', load: () => import('@fontsource-variable/playfair-display') },
  'noto-serif': { label: 'Noto Serif', family: '"Noto Serif Variable", Georgia, serif', category: 'serif', load: () => import('@fontsource-variable/noto-serif') },
  'roboto-slab': { label: 'Roboto Slab', family: '"Roboto Slab Variable", Georgia, serif', category: 'serif', load: () => import('@fontsource-variable/roboto-slab') },
  oxanium: { label: 'Oxanium', family: '"Oxanium Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/oxanium') },
  manrope: { label: 'Manrope', family: '"Manrope Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/manrope') },
  'space-grotesk': { label: 'Space Grotesk', family: '"Space Grotesk Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/space-grotesk') },
  montserrat: { label: 'Montserrat', family: '"Montserrat Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/montserrat') },
  'ibm-plex-sans': { label: 'IBM Plex Sans', family: '"IBM Plex Sans Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/ibm-plex-sans') },
  'source-sans-3': { label: 'Source Sans 3', family: '"Source Sans 3 Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/source-sans-3') },
  'instrument-sans': { label: 'Instrument Sans', family: '"Instrument Sans Variable", "Segoe UI", sans-serif', category: 'sans', load: () => import('@fontsource-variable/instrument-sans') },
  'eb-garamond': { label: 'EB Garamond', family: '"EB Garamond Variable", Georgia, serif', category: 'serif', load: () => import('@fontsource-variable/eb-garamond') },
  'instrument-serif': { label: 'Instrument Serif', family: '"Instrument Serif", Georgia, serif', category: 'serif', load: () => import('@fontsource/instrument-serif') },
  "ibm-plex-mono": { label: "IBM Plex Mono", family: '"IBM Plex Mono", Consolas, monospace', category: 'mono' },
  system: { label: 'System', family: 'system-ui, sans-serif', category: 'sans' },
} as const;

export type StudioFont = keyof typeof fonts;

const loaded = new Set<StudioFont>();

export function loadStudioFont(font: StudioFont) {
  const entry = fonts[font];
  if (!('load' in entry) || loaded.has(font)) return;
  loaded.add(font);
  void entry.load().catch(() => loaded.delete(font));
}
