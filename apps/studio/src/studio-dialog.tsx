import { Dialog } from '@base-ui/react/dialog';
import type { ReactElement, ReactNode } from 'react';
import { X } from './studio-icons.tsx';
import { Button } from './button.tsx';

export function StudioDialog({ open, onOpenChange, title, children, trigger, className, container }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  trigger?: ReactElement;
  className?: string;
  container?: HTMLElement | null | undefined;
}) {
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    {trigger && <Dialog.Trigger render={trigger} />}
    <Dialog.Portal container={container}>
      <Dialog.Backdrop className="studio-backdrop" />
      <Dialog.Popup className={className ? 'studio-dialog ' + className : 'studio-dialog'}>
        <header><Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close render={<Button variant="ghost" size="icon" aria-label="Close" />}><X /></Dialog.Close>
        </header>
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}
