import { useEffect, useState, type RefObject } from 'react';
import { Tooltip } from '@base-ui/react/tooltip';
import { LocateFixed, Maximize, Minimize, Minus, Plus } from 'lucide-react';
import { Button } from './button.tsx';

export function ViewportControls({ label, target, zoom, zoomIn, zoomOut, reset, fit, canZoomIn, canZoomOut, canFit = true }: {
  label: string;
  target: RefObject<HTMLElement | null>;
  zoom: number;
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
  fit?: () => void;
  canZoomIn: boolean;
  canZoomOut: boolean;
  canFit?: boolean;
}) {
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    function update() { setFullscreen(document.fullscreenElement === target.current); }
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, [target]);

  function toggleFullscreen() {
    const action = fullscreen ? document.exitFullscreen() : target.current?.requestFullscreen();
    void action?.catch(() => undefined);
  }

  const actions = [
    { label: 'Zoom out', icon: Minus, run: zoomOut, disabled: !canZoomOut },
    { label: 'Zoom in', icon: Plus, run: zoomIn, disabled: !canZoomIn },
    ...(fit ? [{ label: 'Fit ' + label.toLowerCase(), icon: LocateFixed, run: fit, disabled: !canFit }] : []),
    ...(document.fullscreenEnabled ? [{
      label: fullscreen ? 'Exit fullscreen' : 'Enter fullscreen', icon: fullscreen ? Minimize : Maximize,
      run: toggleFullscreen, disabled: false,
    }] : []),
  ];

  return <Tooltip.Provider delay={350}>
    <div className="zoom-tools" role="group" aria-label={label + ' view controls'}>
      {actions.map(({ label, icon: Icon, run, disabled }, index) => <div className="viewport-control" key={index}>
        {index === 1 && <Button variant="ghost" className="zoom-reset" onClick={reset}
          title="Reset zoom to 100%" aria-label="Reset zoom to 100%">
          <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        </Button>}
        <Tooltip.Root>
          <Tooltip.Trigger render={<Button variant="ghost" size="icon" />} aria-label={label} disabled={disabled} onClick={run}>
            <Icon aria-hidden="true" />
          </Tooltip.Trigger>
          <Tooltip.Portal container={fullscreen ? target.current : undefined}>
            <Tooltip.Positioner side="top" sideOffset={6} className="appearance-positioner">
              <Tooltip.Popup className="studio-tooltip" role="tooltip">{label}</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      </div>)}
    </div>
  </Tooltip.Provider>;
}
