import { Fragment, useEffect, useState, type RefObject } from 'react';
import { LocateFixed, Maximize, Minimize, Minus, Plus } from './studio-icons.tsx';
import { Button } from './button.tsx';
import { ButtonGroup } from './button-group.tsx';
import { IconButton } from './icon-button.tsx';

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

  return (
    <ButtonGroup className="viewport-toolbar zoom-tools" aria-label={label + ' view controls'}>
      {actions.map(({ label, icon: Icon, run, disabled }, index) => <Fragment key={index}>
        {index === 1 && <Button variant="ghost" className="zoom-reset" onClick={reset}
          title="Reset zoom to 100%" aria-label="Reset zoom to 100%">
          <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        </Button>}
        <IconButton label={label} container={fullscreen ? target.current : undefined} disabled={disabled} onClick={run}>
          <Icon aria-hidden="true" />
        </IconButton>
      </Fragment>)}
    </ButtonGroup>
  );
}
