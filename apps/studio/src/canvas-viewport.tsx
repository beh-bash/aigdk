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

export function CanvasViewport({ label, drawing = false, children }: {
  label: string; drawing?: boolean; children: ReactNode;
}) {
  const pan = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);

  return <ScrollArea className="scene-viewport" viewport={{
    'aria-label': label,
    onPointerDown: (event) => {
      if (drawing || event.button !== 0 || event.pointerType === 'touch' ||
        (event.target instanceof Element && event.target.closest('button, [data-canvas-interactive]'))) return;
      const view = event.currentTarget;
      pan.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop };
    },
    onPointerMove: (event) => {
      const start = pan.current;
      if (start?.id !== event.pointerId) return;
      const view = event.currentTarget;
      if (!view.hasPointerCapture(event.pointerId)) {
        if (Math.hypot(start.x - event.clientX, start.y - event.clientY) < 4) return;
        view.setPointerCapture(event.pointerId);
      }
      view.scrollLeft = start.left + start.x - event.clientX;
      view.scrollTop = start.top + start.y - event.clientY;
    },
    onPointerUp: () => { pan.current = null; },
    onPointerCancel: () => { pan.current = null; },
    onPointerLeave: (event) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) pan.current = null;
    },
    onLostPointerCapture: () => { pan.current = null; },
  }}><div className="canvas-stage">{children}</div></ScrollArea>;
}
