import { ContextMenu } from '@base-ui/react/context-menu';
import type { ReactElement } from 'react';
import { Trash2 } from './studio-icons.tsx';

export function RecordContextMenu({ children, label, remove }: { children: ReactElement; label: string; remove: () => void }) {
  return <ContextMenu.Root>
    <ContextMenu.Trigger render={children} />
    <ContextMenu.Portal>
      <ContextMenu.Positioner className="appearance-positioner">
        <ContextMenu.Popup className="studio-actions-menu">
          <ContextMenu.Item className="text-destructive" onClick={remove}><Trash2 aria-hidden="true" />{label}</ContextMenu.Item>
        </ContextMenu.Popup>
      </ContextMenu.Positioner>
    </ContextMenu.Portal>
  </ContextMenu.Root>;
}
