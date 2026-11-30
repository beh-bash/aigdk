import { Dialog } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from './button.tsx';

export function StudioDialog({ open, onOpenChange, title, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Backdrop className="studio-backdrop" />
      <Dialog.Popup className="studio-dialog">
        <header><Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close render={<Button variant="ghost" size="icon" aria-label="Close" />}><X /></Dialog.Close>
        </header>
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}
