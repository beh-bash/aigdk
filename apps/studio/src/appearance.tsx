import { useEffect, useState, type ReactNode } from 'react';
import { Tabs } from '@base-ui/react/tabs';
import { useShallow } from 'zustand/react/shallow';
import { Monitor, Moon, Palette, Settings, Sun } from './studio-icons.tsx';
import { baseColors, iconLibraries, layouts, modes, styles, themes, useAppearance, type Appearance, type IconLibrary } from './appearance-store.ts';
import { fonts, loadStudioFont, type StudioFont } from './studio-fonts.ts';
import { Button } from './button.tsx';
import { ScrollArea } from './scroll-area.tsx';
import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue } from './select.tsx';
import { StudioDialog } from './studio-dialog.tsx';

const modeIcons = { system: Monitor, light: Sun, dark: Moon };
const fontOptions = Object.keys(fonts) as StudioFont[];

function AppearanceEffects() {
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

export function AppearanceMenu() {
  const appearance = useAppearance((state) => state.appearance);
  const updateAppearance = useAppearance((state) => state.updateAppearance);
  const previewAppearance = useAppearance((state) => state.previewAppearance);
  const [open, setOpen] = useState(false);

  function field<K extends keyof Appearance>(name: K) {
    return {
      value: appearance[name],
      onChange: (value: Appearance[K]) => updateAppearance({ [name]: value }),
      onPreview: (value?: Appearance[K]) => previewAppearance(value === undefined ? undefined : { [name]: value }),
    };
  }

  return <>
    <AppearanceEffects />
    <StudioDialog open={open} onOpenChange={(value) => {
      setOpen(value);
      if (!value) previewAppearance();
    }} title="Studio settings" className="settings-dialog"
      trigger={<Button variant="ghost" size="icon" aria-label="Settings" title="Settings"><Settings aria-hidden="true" /></Button>}>
      <Tabs.Root className="settings-layout" defaultValue="appearance" orientation="vertical">
        <Tabs.List className="settings-tabs" aria-label="Settings sections">
          <Tabs.Tab value="appearance"><Palette size={15} aria-hidden="true" /> Appearance</Tabs.Tab>
        </Tabs.List>
        <ScrollArea className="settings-scroll" horizontal={false} viewport={{ 'aria-label': 'Settings content' }}>
          <Tabs.Panel value="appearance" className="settings-fields">
            <Preference label="Style" options={styles} {...field('style')} />
            <Preference label="Workspace layout" options={layouts} {...field('layout')} />
            <Preference label="Base color" options={baseColors} {...field('baseColor')}
              labelFor={(color) => color === 'neutral-oled' ? 'Neutral OLED' : capitalize(color)} />
            <Preference label="Theme color" options={themes} {...field('theme')} marker={(value) =>
              <span aria-hidden="true" className="size-3.5 shrink-0 border border-border bg-(--accent)" data-accent-swatch={value} />} />
            <Preference label="Mode" options={modes} {...field('mode')} marker={(value) => {
              const Icon = modeIcons[value];
              return <Icon aria-hidden="true" />;
            }} />
            <Preference label="Font" options={fontOptions} labelFor={(font) => fonts[font].label} {...field('font')} />
            <Preference label="Heading font" options={['inherit', ...fontOptions]} labelFor={(font) =>
              font === 'inherit' ? 'Inherit' : fonts[font].label} {...field('fontHeading')} />
            <Preference label="Icon library" options={Object.keys(iconLibraries) as IconLibrary[]}
              labelFor={(iconLibrary) => iconLibraries[iconLibrary]} {...field('iconLibrary')} />
          </Tabs.Panel>
        </ScrollArea>
      </Tabs.Root>
    </StudioDialog>
  </>;
}

function Preference<T extends string>({ label, value, options, labelFor = capitalize, onChange, onPreview, marker }: {
  label: string; value: T; options: readonly T[]; labelFor?: (option: T) => string;
  onChange: (value: T) => void; onPreview: (value?: T) => void; marker?: (option: T) => ReactNode;
}) {
  const items = options.map((option) => ({ value: option, label: labelFor(option) }));
  return <div className="grid gap-1.5">
    <Select items={items} value={value} onValueChange={(option) => { if (option !== null) onChange(option); }}
      onOpenChange={(isOpen) => { if (!isOpen) onPreview(); }}>
      <SelectLabel className="text-sm leading-none font-medium">{label}</SelectLabel>
      <SelectTrigger className="w-full">
        <SelectValue className="flex flex-1 items-center gap-2 text-left">{marker?.(value)}{labelFor(value)}</SelectValue>
      </SelectTrigger>
      <SelectContent onPointerLeave={() => onPreview()}>
        {items.map(({ value: option, label }) => <SelectItem value={option} key={option}
          onPointerEnter={(event) => { if (event.pointerType !== 'touch') onPreview(option); }}
          onFocus={() => onPreview(option)}>
          {marker?.(option)}{label}
        </SelectItem>)}
      </SelectContent>
    </Select>
  </div>;
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).replaceAll('-', ' ');
}
