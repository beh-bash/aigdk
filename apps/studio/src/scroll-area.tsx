import { ScrollArea as Primitive } from '@base-ui/react/scroll-area';
import { clsx } from 'clsx';
import type { ReactNode, Ref } from 'react';

// shadcn/ui Base Scroll Area. Base UI positions both tracks over the viewport.
export function ScrollArea({ className, children, viewport, viewportRef, horizontal = true }: {
  className: string;
  children: ReactNode;
  viewport?: Primitive.Viewport.Props;
  viewportRef?: Ref<HTMLDivElement>;
  horizontal?: boolean;
}) {
  return <Primitive.Root data-slot="scroll-area" className={clsx('relative', className)}>
    <Primitive.Viewport {...viewport} ref={viewportRef} data-slot="scroll-area-viewport"
      className="size-full overscroll-contain rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1">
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
    className={clsx('z-10 flex touch-none p-0.5 opacity-60 transition-opacity select-none data-hovering:opacity-100 data-scrolling:opacity-100',
      orientation === 'horizontal' ? 'h-2.5 flex-col' : 'w-2.5')}>
    <Primitive.Thumb data-slot="scroll-area-thumb" className="relative flex-1 rounded-full bg-muted-foreground/65" />
  </Primitive.Scrollbar>;
}
