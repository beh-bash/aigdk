import { clsx } from 'clsx';
import type { ComponentProps } from 'react';
import { Textarea } from './form-controls.tsx';
import { twMerge } from 'tailwind-merge';

export function InputGroup({ className, ...props }: ComponentProps<'div'>) {
  return <div role="group" data-slot="input-group" className={clsx(
    'group/input-group relative flex w-full min-w-0 flex-col rounded-(--radius-ui) border border-input outline-none transition-colors has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot=input-group-control]:focus-visible]:ring-1 has-[[data-slot=input-group-control]:focus-visible]:ring-ring/50 dark:bg-input/30',
    className,
  )} {...props} />;
}

export function InputGroupAddon({ align = 'block-end', className, ...props }: ComponentProps<'div'> & { align?: 'block-start' | 'block-end' }) {
  return <div data-slot="input-group-addon" data-align={align} className={clsx(
    'flex w-full min-w-0 flex-wrap items-center gap-2 px-2.5 text-xs text-muted-foreground',
    align === 'block-start' ? 'order-first pt-2' : 'order-last pb-2',
    className,
  )} {...props} />;
}

export function InputGroupTextarea({ className, ...props }: ComponentProps<typeof Textarea>) {
  return <Textarea data-slot="input-group-control" className={twMerge(
    'flex-1 rounded-none border-0 bg-transparent shadow-none ring-0 focus-visible:ring-0 dark:bg-transparent',
    className,
  )} {...props} />;
}
