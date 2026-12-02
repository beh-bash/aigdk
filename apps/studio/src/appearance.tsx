import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { useShallow } from 'zustand/react/shallow';
import { CaseSensitive, ChevronRight, Code, Image, Monitor, Moon, Plus, Sun, Type } from './studio-icons.tsx';
import { baseColors, layouts, modes, styles, themes, useAppearance, type Appearance } from './appearance-store.ts';
import { fonts, loadStudioFont, type StudioFont } from './studio-fonts.ts';
import { Button } from './button.tsx';
import { Input } from './form-controls.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { Select, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectLabel, SelectTrigger, SelectValue } from './select.tsx';

const modeIcons = { system: Monitor, light: Sun, dark: Moon };
const fontOptions = Object.keys(fonts) as StudioFont[];
const fontGroups = ([
  { id: 'sans', label: 'Sans', Icon: CaseSensitive },
  { id: 'mono', label: 'Mono', Icon: Code },
  { id: 'serif', label: 'Serif', Icon: Type },
] as const).map((category) => ({ ...category, items: fontOptions
  .filter((font) => fonts[font].category === category.id)
  .map((font) => ({ value: font, label: fonts[font].label })) }));
const fontItems = fontGroups.flatMap(({ items }) => items);

export function AppearanceEffects() {
  const effective = useAppearance(useShallow(({ appearance, preview }) => ({ ...appearance, ...preview })));
  const { mode, baseColor, theme, style, layout, font, fontHeading } = effective;

  useEffect(() => {
    const root = document.documentElement;
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    function applyMode() {
      root.dataset.theme = mode === 'system' ? (system.matches ? 'dark' : 'light') : mode;
    }
    applyMode();
    system.addEventListener('change', applyMode);
    return () => system.removeEventListener('change', applyMode);
  }, [mode]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.baseColor = baseColor;
    root.dataset.accentTheme = theme;
    root.dataset.studioStyle = style;
    root.dataset.workspaceLayout = layout;
    root.dataset.studioFont = font;
    root.dataset.studioHeadingFont = fontHeading;
    root.style.setProperty('--appearance-font', fonts[font].family);
    root.style.setProperty('--appearance-heading-font', fontHeading === 'inherit' ? '' : fonts[fontHeading].family);
    loadStudioFont(font);
    if (fontHeading !== 'inherit') loadStudioFont(fontHeading);
  }, [baseColor, theme, style, layout, font, fontHeading]);

  return null;
}

export function AppearanceSettings() {
  const appearance = useAppearance((state) => state.appearance);
  const updateAppearance = useAppearance((state) => state.updateAppearance);
  const resetAppearance = useAppearance((state) => state.resetAppearance);
  const previewAppearance = useAppearance((state) => state.previewAppearance);
  const [previewStyle, setPreviewStyle] = useState<Appearance['style']>();
  const sampleStyle = previewStyle ?? appearance.style;

  useEffect(() => () => previewAppearance(), [previewAppearance]);

  function field<K extends keyof Appearance>(name: K) {
    return {
      value: appearance[name],
      onChange: (value: Appearance[K]) => updateAppearance({ [name]: value }),
      onPreview: (value?: Appearance[K]) => previewAppearance(value === undefined ? undefined : { [name]: value }),
    };
  }

  return <ScrollArea className="view-scroll" horizontal={false} viewport={{ 'aria-label': 'Appearance settings' }}>
    <div className="appearance-settings view-scroll-content">
      <h1 className="text-lg font-semibold">Appearance</h1>
      <div className="appearance-settings-body">
        <div className="settings-fields">
          <fieldset className="appearance-group">
            <legend>Theme</legend>
            <Preference label="Mode" options={modes} {...field('mode')} marker={(value) => {
              const Icon = modeIcons[value];
              return <Icon aria-hidden="true" />;
            }} />
            <Preference label="Base color" options={baseColors} {...field('baseColor')}
              labelFor={(color) => color === 'neutral-oled' ? 'Neutral OLED' : capitalize(color)} />
            <Preference label="Theme color" options={themes} {...field('theme')} marker={(value) =>
              <span aria-hidden="true" className="size-3.5 shrink-0 border border-border bg-(--accent)" data-accent-swatch={value} />} />
          </fieldset>
          <fieldset className="appearance-group">
            <legend>Workspace</legend>
            <Preference label="Workspace layout" options={layouts} value={appearance.layout}
              onChange={(layout) => updateAppearance({ layout })} />
            <Preference label="Style" options={styles} {...field('style')} onPreview={setPreviewStyle} />
          </fieldset>
          <fieldset className="appearance-group">
            <legend>Typography</legend>
            <FontPreference label="Font" value={appearance.font} onChange={(font) => updateAppearance({ font })} />
            <FontPreference label="Heading font" value={appearance.fontHeading} allowInherit
              onChange={(fontHeading) => updateAppearance({ fontHeading })} />
          </fieldset>
        </div>
        <section className="appearance-preview" aria-label="Studio preview">
          <h2 className="font-medium">Preview</h2>
          <div inert data-studio-style={sampleStyle} data-layout={appearance.layout} className="appearance-preview-controls">
            <div className="appearance-preview-pane">
              <div className="appearance-preview-bar">Scenes</div>
              <div className="grid gap-1 p-2 text-xs">
                <div className="sidebar-row" aria-current="page"><Image aria-hidden="true" /><span className="sidebar-label">Relay station</span></div>
                <div className="sidebar-row"><Image aria-hidden="true" /><span className="sidebar-label">Service landing</span></div>
              </div>
            </div>
            <div className="appearance-preview-pane">
              <div className="appearance-preview-bar">
                <span>Scenes</span><ChevronRight aria-hidden="true" className="size-3" /><span>Relay station</span>
              </div>
              <div className="grid gap-4 p-3">
                <div>
                  <h3 className="font-semibold">Relay station</h3>
                  <p className="text-xs text-muted-foreground">A lookout on the coast.</p>
                </div>
                <label className="grid gap-1.5 text-xs font-medium">
                  Scene title
                  <Input value="Relay station" readOnly />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button><Plus aria-hidden="true" />New scene</Button>
                  <Button variant="outline">Cancel</Button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
      <footer className="mt-6 border-t border-border pt-4">
        <AlertDialog.Root>
          <AlertDialog.Trigger render={<Button variant="destructive" />}>Reset appearance</AlertDialog.Trigger>
          <AlertDialog.Portal>
            <AlertDialog.Backdrop className="studio-backdrop" />
            <AlertDialog.Popup className="studio-dialog">
              <header><AlertDialog.Title className="text-sm font-semibold">Reset appearance?</AlertDialog.Title></header>
              <div className="studio-dialog-body">
                <AlertDialog.Description className="text-xs text-muted-foreground">
                  This replaces your saved Studio appearance settings with the defaults.
                </AlertDialog.Description>
              </div>
              <footer className="studio-dialog-footer">
                <AlertDialog.Close render={<Button variant="outline" />}>Cancel</AlertDialog.Close>
                <AlertDialog.Close render={<Button variant="destructive" />} onClick={() => {
                  setPreviewStyle(undefined);
                  resetAppearance();
                }}>Reset appearance</AlertDialog.Close>
              </footer>
            </AlertDialog.Popup>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      </footer>
    </div>
  </ScrollArea>;
}

function Preference<T extends string>({ label, value, options, labelFor = capitalize, onChange, onPreview, marker }: {
  label: string; value: T; options: readonly T[]; labelFor?: (option: T) => string;
  onChange: (value: T) => void; onPreview?: (value?: T) => void; marker?: (option: T) => ReactNode;
}) {
  const items = options.map((option) => ({ value: option, label: labelFor(option) }));
  return <div className="grid gap-1.5">
    <Select items={items} value={value} onValueChange={(option) => { if (option !== null) onChange(option); }}
      onOpenChange={(isOpen) => { if (!isOpen) onPreview?.(); }}>
      <SelectLabel className="text-sm leading-none font-medium">{label}</SelectLabel>
      <SelectTrigger className="w-full">
        <SelectValue className="flex flex-1 items-center gap-2 text-left">{marker?.(value)}{labelFor(value)}</SelectValue>
      </SelectTrigger>
      <SelectContent onPointerLeave={() => onPreview?.()}>
        {items.map(({ value: option, label }) => <SelectItem value={option} key={option}
          onPointerEnter={(event) => { if (event.pointerType !== 'touch') onPreview?.(option); }}
          onFocus={() => onPreview?.(option)}>
          {marker?.(option)}{label}
        </SelectItem>)}
      </SelectContent>
    </Select>
  </div>;
}

function FontPreference({ label, value, onChange, allowInherit }: {
  label: string;
} & ({ allowInherit?: false; value: StudioFont; onChange: (font: StudioFont) => void }
  | { allowInherit: true; value: Appearance['fontHeading']; onChange: (font: Appearance['fontHeading']) => void })) {
  const viewport = useRef<HTMLDivElement>(null);
  const pointerOpen = useRef(false);
  return <div className="grid min-w-0 gap-1.5">
    <Select<Appearance['fontHeading']> items={allowInherit ? [{ value: 'inherit', label: 'Inherit' }, ...fontItems] : fontItems} value={value}
      onOpenChange={(open, { event }) => {
        if (!open) return;
        pointerOpen.current = event instanceof MouseEvent && event.detail > 0;
        fontOptions.forEach(loadStudioFont);
      }}
      onOpenChangeComplete={(open) => {
        if (open && allowInherit && pointerOpen.current && viewport.current) viewport.current.scrollTop = 0;
      }}
      onValueChange={(font) => {
        if (font === 'inherit') { if (allowInherit) onChange(font); }
        else if (font) onChange(font);
      }}>
      <SelectLabel className="text-sm leading-none font-medium">{label}</SelectLabel>
      <SelectTrigger className="w-full min-w-0"><SelectValue className="truncate" /></SelectTrigger>
      <SelectContent viewportRef={viewport}>
        {allowInherit && <SelectItem value="inherit">Inherit</SelectItem>}
        {fontGroups.map(({ id, label, Icon, items }) => <SelectGroup key={id}>
          <SelectGroupLabel className="px-2 py-1 text-xs text-muted-foreground">{label}</SelectGroupLabel>
          {items.map(({ value, label }) =>
            <SelectItem key={value} value={value} title={label}>
              <span className="min-w-0 flex-1 truncate" style={{ fontFamily: fonts[value].family }}>{label}</span>
              <Icon className="text-muted-foreground" aria-hidden="true" />
            </SelectItem>)}
        </SelectGroup>)}
      </SelectContent>
    </Select>
  </div>;
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).replaceAll('-', ' ');
}
