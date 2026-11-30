import { ContextMenu } from '@base-ui/react/context-menu';
import type { ReactNode } from 'react';

export function CanvasMenu({ children, actions }: {
  children: ReactNode;
  actions: { label: string; run: () => void; disabled?: boolean | undefined }[];
}) {
  return <ContextMenu.Root>
    <ContextMenu.Trigger className="canvas-menu-trigger">{children}</ContextMenu.Trigger>
    <ContextMenu.Portal>
      <ContextMenu.Positioner className="appearance-positioner">
        <ContextMenu.Popup className="studio-menu">
          {actions.map(({ label, run, disabled }) => <ContextMenu.Item key={label} onClick={run} disabled={disabled}>
            {label}
          </ContextMenu.Item>)}
        </ContextMenu.Popup>
      </ContextMenu.Positioner>
    </ContextMenu.Portal>
  </ContextMenu.Root>;
}
