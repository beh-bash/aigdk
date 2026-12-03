import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollArea } from './scroll-area.tsx';

export function useCanvasZoom(width: number, height: number, enabled = true) {
  const shell = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [manualZoom, setManualZoom] = useState<number>();
  const ready = size.width > 0 && size.height > 0;
  const zoom = manualZoom ?? (ready ? Math.min(size.width / width, size.height / height, 4) : 1);

  useLayoutEffect(() => {
    const element = shell.current;
    if (!enabled || !element) return;
    if (element.clientWidth && element.clientHeight) {
      setSize({ width: element.clientWidth, height: element.clientHeight });
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width && entry.contentRect.height) setSize({
        width: entry.contentRect.width, height: entry.contentRect.height,
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled]);

  return {
    shell, zoom, ready,
    zoomOut: () => setManualZoom(Math.max(.05, zoom / 1.25)),
    zoomIn: () => setManualZoom(Math.min(4, zoom * 1.25)),
    reset: () => setManualZoom(1),
    fit: () => setManualZoom(undefined),
  };
}

export function CanvasViewport({ label, drawing = false, onBackgroundClick, children }: {
  label: string; drawing?: boolean; onBackgroundClick?: () => void; children: ReactNode;
}) {
  const pan = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const [panning, setPanning] = useState(false);

  function finishPan() {
    pan.current = null;
    setPanning(false);
  }

  return <ScrollArea className="scene-viewport" viewport={{
    'aria-label': label,
    ...(panning && { className: 'canvas-panning' }),
    onPointerDown: (event) => {
      if (event.button === 0) press.current = { x: event.clientX, y: event.clientY };
      if (drawing || event.button !== 1 || event.pointerType === 'touch') return;
      event.preventDefault();
      const view = event.currentTarget;
      pan.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop };
      view.setPointerCapture(event.pointerId);
      setPanning(true);
    },
    onPointerMove: (event) => {
      const start = pan.current;
      if (start?.id !== event.pointerId) return;
      const view = event.currentTarget;
      view.scrollLeft = start.left + start.x - event.clientX;
      view.scrollTop = start.top + start.y - event.clientY;
    },
    onPointerUp: finishPan,
    onPointerCancel: finishPan,
    onLostPointerCapture: finishPan,
    onAuxClick: (event) => { if (event.button === 1) event.preventDefault(); },
    onClick: (event) => {
      const start = press.current;
      press.current = null;
      if (drawing || event.defaultPrevented || event.button !== 0 ||
          (start && Math.hypot(start.x - event.clientX, start.y - event.clientY) >= 4) ||
          (event.target instanceof Element && event.target.closest('button, [data-canvas-interactive]'))) return;
      onBackgroundClick?.();
    },
  }}><div className="canvas-stage">{children}</div></ScrollArea>;
}
