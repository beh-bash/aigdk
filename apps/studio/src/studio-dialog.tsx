import { Dialog } from '@base-ui/react/dialog';
import type { ReactElement, ReactNode } from 'react';
import { X } from './studio-icons.tsx';
import { Button } from './button.tsx';
import { ScrollArea } from './scroll-area.tsx';

export function StudioDialog({ open, onOpenChange, title, children, trigger, className, container, description, footer }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  trigger?: ReactElement;
  className?: string;
  container?: HTMLElement | null | undefined;
  description?: ReactNode;
  footer?: ReactNode;
}) {
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    {trigger && <Dialog.Trigger render={trigger} />}
    <Dialog.Portal container={container}>
      <Dialog.Backdrop className="studio-backdrop" />
      <Dialog.Popup className={className ? 'studio-dialog ' + className : 'studio-dialog'}>
        <header>
          <div className="min-w-0">
            <Dialog.Title className="text-sm font-semibold">{title}</Dialog.Title>
            {description && <Dialog.Description className="mt-1 text-xs text-muted-foreground">{description}</Dialog.Description>}
          </div>
          <Dialog.Close render={<Button variant="ghost" size="icon-sm" aria-label="Close" />}><X aria-hidden="true" /></Dialog.Close>
        </header>
        <ScrollArea className="studio-dialog-scroll" horizontal={false} viewport={{ 'aria-label': title + ' content' }}>
          <div className="studio-dialog-body">{children}</div>
        </ScrollArea>
        {footer && <footer className="studio-dialog-footer">{footer}</footer>}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}
