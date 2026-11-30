import { Tooltip } from '@base-ui/react/tooltip';
import { Button, type ButtonProps } from './button.tsx';

export function IconButton({ label, side = 'top', container, type = 'button', variant = 'ghost', size = 'icon', ...props }: Omit<ButtonProps, 'render'> & {
  label: string; side?: Tooltip.Positioner.Props['side']; container?: Tooltip.Portal.Props['container'];
}) {
  return <Tooltip.Root>
    <Tooltip.Trigger render={<Button variant={variant} size={size} type={type} {...props} />} aria-label={label} />
    <Tooltip.Portal container={container}>
      <Tooltip.Positioner side={side} sideOffset={6} className="appearance-positioner">
        <Tooltip.Popup className="studio-tooltip" role="tooltip">{label}</Tooltip.Popup>
      </Tooltip.Positioner>
    </Tooltip.Portal>
  </Tooltip.Root>;
}
