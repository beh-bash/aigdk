import { Select as SelectPrimitive } from '@base-ui/react/select';
import { clsx } from 'clsx';
import type { Ref } from 'react';
import { twMerge } from 'tailwind-merge';
import { ScrollArea } from './scroll-area.tsx';
import { Check, ChevronDown } from './studio-icons.tsx';

export const Select = SelectPrimitive.Root;
export const SelectLabel = SelectPrimitive.Label;
export const SelectValue = SelectPrimitive.Value;
export const SelectGroup = SelectPrimitive.Group;
export const SelectGroupLabel = SelectPrimitive.GroupLabel;

// Base UI Lyra Select, with the Studio radius and density tokens.
export function SelectTrigger({ children, className, ...props }: Omit<SelectPrimitive.Trigger.Props, 'className'> & { className?: string }) {
  return <SelectPrimitive.Trigger data-slot="select-trigger" className={clsx(
    "flex h-(--control-height) w-fit items-center justify-between gap-1.5 rounded-(--radius-ui) border border-input bg-transparent py-2 pr-2 pl-2.5 text-xs whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30 dark:hover:bg-input/50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
    className,
  )} {...props}>
    {children}
    <SelectPrimitive.Icon render={<ChevronDown className="text-muted-foreground" aria-hidden="true" />} />
  </SelectPrimitive.Trigger>;
}

export function SelectContent({ children, viewportRef, ...props }: SelectPrimitive.Popup.Props & { viewportRef?: Ref<HTMLDivElement> }) {
  return <SelectPrimitive.Portal>
    <SelectPrimitive.Positioner side="bottom" sideOffset={4} alignItemWithTrigger={false} className="isolate z-50">
      <SelectPrimitive.Popup data-slot="select-content"
        className="relative w-(--anchor-width) min-w-36 overflow-hidden rounded-(--radius-ui) bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10"
        {...props}>
        <ScrollArea className="min-w-0" horizontal={false} {...(viewportRef && { viewportRef })} viewport={{
          className: 'max-h-(--available-height) overflow-x-hidden',
          render: <SelectPrimitive.List />,
        }}>
          {children}
        </ScrollArea>
      </SelectPrimitive.Popup>
    </SelectPrimitive.Positioner>
  </SelectPrimitive.Portal>;
}

export function SelectItem({ children, ...props }: SelectPrimitive.Item.Props) {
  return <SelectPrimitive.Item data-slot="select-item"
    className="relative flex w-full cursor-default items-center gap-2 rounded-(--radius-ui) py-2 pr-8 pl-2 text-xs outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0"
    {...props}>
    <SelectPrimitive.ItemText className="flex min-w-0 flex-1 items-center gap-2 whitespace-nowrap">{children}</SelectPrimitive.ItemText>
    <SelectPrimitive.ItemIndicator render={<span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center" />}>
      <Check aria-hidden="true" />
    </SelectPrimitive.ItemIndicator>
  </SelectPrimitive.Item>;
}

type SelectOption = { value: string; label: string };
type SelectOptionGroup = { label: string; options: SelectOption[] };

export function SelectField({ label, options, placeholder, triggerClassName, onValueChange, ...props }: {
  label: string;
  options: (SelectOption | SelectOptionGroup)[];
  placeholder?: string;
  triggerClassName?: string;
  onValueChange?: (value: string) => void;
} & Pick<SelectPrimitive.Root.Props<string>, 'name' | 'value' | 'defaultValue' | 'disabled' | 'required'>) {
  const items = options.flatMap((entry) => 'options' in entry ? entry.options : [entry]);

  function renderOption({ value, label }: SelectOption, index: number) {
    return <SelectItem value={value} key={`${value}:${index}`} title={label}><span className="truncate">{label}</span></SelectItem>;
  }

  return <div className="grid min-w-0 gap-1">
    <Select<string> items={items} {...props} onValueChange={(value) => { if (value !== null) onValueChange?.(value); }}>
      <SelectLabel className="text-xs font-medium">{label}</SelectLabel>
      <SelectTrigger className={twMerge('w-full min-w-0', triggerClassName)}>
        <SelectValue className="min-w-0 truncate text-left" placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((entry, index) => 'options' in entry
          ? entry.options.length > 0 && <SelectPrimitive.Group key={entry.label}>
            <SelectPrimitive.GroupLabel className="px-2 py-1 text-xs text-muted-foreground">{entry.label}</SelectPrimitive.GroupLabel>
            {entry.options.map(renderOption)}
          </SelectPrimitive.Group>
          : renderOption(entry, index))}
      </SelectContent>
    </Select>
  </div>;
}
