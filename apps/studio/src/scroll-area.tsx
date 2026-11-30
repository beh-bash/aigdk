import { ScrollArea as Primitive } from '@base-ui/react/scroll-area';
import { clsx } from 'clsx';
import type { ReactNode } from 'react';

// shadcn/ui Base Lyra Scroll Area with a second scrollbar for the canvas.
export function ScrollArea({ className, children, viewport, horizontal = true }: {
  className: string;
  children: ReactNode;
  viewport?: Primitive.Viewport.Props;
  horizontal?: boolean;
}) {
  return <Primitive.Root data-slot="scroll-area" className={clsx('relative', className)}>
    <Primitive.Viewport {...viewport} data-slot="scroll-area-viewport"
      className="size-full rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1">
      <Primitive.Content className={horizontal ? 'w-max min-h-full' : 'min-h-full'}
        style={{ minWidth: horizontal ? '100%' : '0' }}>{children}</Primitive.Content>
    </Primitive.Viewport>
    <ScrollBar orientation="vertical" />
    {horizontal && <ScrollBar orientation="horizontal" />}
    <Primitive.Corner />
  </Primitive.Root>;
}

function ScrollBar({ orientation }: { orientation: 'vertical' | 'horizontal' }) {
  return <Primitive.Scrollbar data-slot="scroll-area-scrollbar" data-orientation={orientation} orientation={orientation}
    className="flex touch-none p-px transition-colors select-none data-horizontal:h-2.5 data-horizontal:flex-col data-horizontal:border-t data-horizontal:border-t-transparent data-vertical:h-full data-vertical:w-2.5 data-vertical:border-l data-vertical:border-l-transparent">
    <Primitive.Thumb data-slot="scroll-area-thumb" className="relative flex-1 rounded-none bg-border" />
  </Primitive.Scrollbar>;
}
