import { clsx } from 'clsx';
import type { ComponentProps } from 'react';
import { LoaderCircle, TriangleAlert } from './studio-icons.tsx';

export function ErrorAlert({ className, children, ...props }: ComponentProps<'div'>) {
  return <div role="alert" data-slot="alert" className={clsx(
    'grid w-full grid-cols-[auto_1fr] items-start gap-x-2 rounded-(--radius-ui) border border-border bg-popover px-2.5 py-2 text-left text-xs text-destructive',
    className,
  )} {...props}>
    <TriangleAlert className="size-4" aria-hidden="true" />
    <div data-slot="alert-description" className="min-w-0 break-words whitespace-pre-line">{children}</div>
  </div>;
}

const badgeVariants = {
  secondary: 'bg-secondary text-secondary-foreground',
  destructive: 'bg-destructive/10 text-destructive',
  outline: 'border border-border text-muted-foreground',
  ghost: 'text-muted-foreground',
};

export function Badge({ className, variant = 'secondary', ...props }: ComponentProps<'span'> & { variant?: keyof typeof badgeVariants }) {
  return <span data-slot="badge" className={clsx(
    'inline-flex w-fit items-center gap-1 rounded-(--radius-ui) px-2 py-0.5 text-xs font-medium [&>svg]:size-3',
    badgeVariants[variant], className,
  )} {...props} />;
}

export function Spinner() {
  return <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />;
}

export function FlowLoading() {
  return <div className="flow-loading" role="status"><Spinner />Loading scene flow…</div>;
}
