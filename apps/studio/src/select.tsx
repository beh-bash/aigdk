import { Select as SelectPrimitive } from '@base-ui/react/select';
import { clsx } from 'clsx';
import { Check, ChevronDown, ChevronUp } from './studio-icons.tsx';

export const Select = SelectPrimitive.Root;
export const SelectLabel = SelectPrimitive.Label;
export const SelectValue = SelectPrimitive.Value;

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

export function SelectContent({ children, ...props }: SelectPrimitive.Popup.Props) {
  return <SelectPrimitive.Portal>
    <SelectPrimitive.Positioner side="bottom" sideOffset={4} alignItemWithTrigger={false} className="isolate z-50">
      <SelectPrimitive.Popup data-slot="select-content"
        className="relative max-h-(--available-height) w-(--anchor-width) min-w-36 overflow-x-hidden overflow-y-auto rounded-(--radius-ui) bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10"
        {...props}>
        <SelectPrimitive.ScrollUpArrow className="top-0 z-10 flex w-full justify-center bg-popover py-1">
          <ChevronUp className="size-4" aria-hidden="true" />
        </SelectPrimitive.ScrollUpArrow>
        <SelectPrimitive.List>{children}</SelectPrimitive.List>
        <SelectPrimitive.ScrollDownArrow className="bottom-0 z-10 flex w-full justify-center bg-popover py-1">
          <ChevronDown className="size-4" aria-hidden="true" />
        </SelectPrimitive.ScrollDownArrow>
      </SelectPrimitive.Popup>
    </SelectPrimitive.Positioner>
  </SelectPrimitive.Portal>;
}

export function SelectItem({ children, ...props }: SelectPrimitive.Item.Props) {
  return <SelectPrimitive.Item data-slot="select-item"
    className="relative flex w-full cursor-default items-center gap-2 rounded-(--radius-ui) py-2 pr-8 pl-2 text-xs outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0"
    {...props}>
    <SelectPrimitive.ItemText className="flex flex-1 items-center gap-2 whitespace-nowrap">{children}</SelectPrimitive.ItemText>
    <SelectPrimitive.ItemIndicator render={<span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center" />}>
      <Check aria-hidden="true" />
    </SelectPrimitive.ItemIndicator>
  </SelectPrimitive.Item>;
}
