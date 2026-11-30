import { clsx } from 'clsx';
import type { ComponentProps } from 'react';

export function ButtonGroup({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="button-group" data-orientation="horizontal" role="group" className={clsx(
    'flex w-fit items-stretch [&>[data-slot=button]:not(:first-child)]:rounded-s-none [&>[data-slot=button]:not(:last-child)]:rounded-e-none [&>[data-slot=button]:focus-visible]:z-10',
    className,
  )} {...props} />;
}
