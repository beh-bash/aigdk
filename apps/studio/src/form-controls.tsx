import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox';
import { Input as InputPrimitive } from '@base-ui/react/input';
import { clsx } from 'clsx';
import type { ComponentProps } from 'react';
import { twMerge } from 'tailwind-merge';
import { Check, ChevronDown } from './studio-icons.tsx';

// Lyra form controls use the same geometry tokens as buttons and appearance selects.
const fieldStyles = 'w-full min-w-0 rounded-(--radius-ui) border border-input bg-transparent text-xs transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:disabled:bg-input/80';

export function Input({ className, ...props }: Omit<InputPrimitive.Props, 'className'> & { className?: string }) {
  return <InputPrimitive data-slot="input" className={twMerge(fieldStyles, 'h-(--control-height) px-2.5 py-1', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={twMerge(fieldStyles, 'min-h-16 resize-y px-2.5 py-2', className)} {...props} />;
}

export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return <span data-slot="native-select-wrapper" className="relative block min-w-0">
    <select data-slot="native-select" className={twMerge(fieldStyles,
      'h-(--control-height) appearance-none ps-2.5 pe-7 [&_option]:bg-popover [&_optgroup]:bg-popover', className)} {...props} />
    <ChevronDown className="pointer-events-none absolute end-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
  </span>;
}

export function Checkbox({ className, ...props }: Omit<CheckboxPrimitive.Root.Props, 'className'> & { className?: string }) {
  return <CheckboxPrimitive.Root data-slot="checkbox" className={clsx(
    'peer inline-flex size-4 shrink-0 items-center justify-center rounded-(--radius-ui) border border-input outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 disabled:opacity-50 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground',
    className,
  )} {...props}>
    <CheckboxPrimitive.Indicator className="flex items-center justify-center">
      <Check className="size-3" aria-hidden="true" />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>;
}
