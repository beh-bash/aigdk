import { useLayoutEffect, useRef, useState } from 'react';
import { maxNavigationWidth, minNavigationWidth, useStudio } from './studio-store.ts';

type Metrics = { width: number; min: number; max: number };
type Side = 'navigation' | 'tools';

function readMetrics(layout: HTMLElement, side: Side): Metrics {
  const pane = layout.querySelector<HTMLElement>(side === 'navigation' ? '#workspace-sidebar' : '#studio-tools')!;
  const width = pane.getBoundingClientRect().width;
  if (side === 'navigation') return { width, min: minNavigationWidth, max: maxNavigationWidth };
  const style = getComputedStyle(pane);
  return { width, min: parseFloat(style.minWidth), max: parseFloat(style.maxWidth) };
}

function constrain(width: number, { min, max }: Metrics) {
  return Math.min(max, Math.max(min, Math.round(width)));
}

export function SidebarResizer({ side }: { side: Side }) {
  const resize = useStudio((state) => side === 'navigation' ? state.actions.resizeNavigation : state.actions.resizeTools);
  const separator = useRef<HTMLDivElement>(null);
  const dragging = useRef<{ start: number; width: number; current: number }>(null);
  const layout = useRef<HTMLElement>(null);
  const [metrics, setMetrics] = useState<Metrics>();
  const [resizing, setResizing] = useState(false);
  const dragWidth = side === 'navigation' ? '--navigation-drag-width' : '--tools-drag-width';
  const direction = side === 'navigation' ? 1 : -1;

  useLayoutEffect(() => {
    const root = separator.current?.closest<HTMLElement>('.studio-layout');
    if (!root) return;
    layout.current = root;
    const update = () => setMetrics(readMetrics(root, side));
    const observer = new ResizeObserver(update);
    observer.observe(root);
    for (const pane of root.querySelectorAll('#workspace-sidebar, #studio-tools')) observer.observe(pane);
    update();
    return () => {
      observer.disconnect();
      root.style.removeProperty(dragWidth);
    };
  }, [dragWidth, side]);

  function end(commit: boolean) {
    const drag = dragging.current;
    if (!drag || !layout.current) return;
    dragging.current = null;
    if (commit && drag.current !== drag.width) resize(constrain(drag.current, readMetrics(layout.current, side)));
    layout.current.style.removeProperty(dragWidth);
    setResizing(false);
  }

  return <div ref={separator} className="sidebar-resizer" data-side={side} role="separator" aria-orientation="vertical"
    aria-label={side === 'navigation' ? 'Resize workspace sidebar' : 'Resize Inspector and Codex panel'}
    aria-controls={side === 'navigation' ? 'workspace-sidebar' : 'studio-tools'} tabIndex={0}
    aria-valuemin={metrics && Math.round(metrics.min)} aria-valuemax={metrics && Math.round(metrics.max)} aria-valuenow={metrics && Math.round(metrics.width)}
    data-resizing={resizing}
    onPointerDown={(event) => {
      if (event.button !== 0 || !event.isPrimary || !layout.current) return;
      const { width, min, max } = readMetrics(layout.current, side);
      if (min === max) return;
      dragging.current = { start: event.clientX, width, current: width };
      event.currentTarget.setPointerCapture(event.pointerId);
      setResizing(true);
    }}
    onPointerMove={(event) => {
      const drag = dragging.current;
      if (!drag || !layout.current) return;
      drag.current = constrain(drag.width + direction * (event.clientX - drag.start), readMetrics(layout.current, side));
      layout.current.style.setProperty(dragWidth, drag.current + 'px');
    }}
    onPointerUp={() => end(true)}
    onLostPointerCapture={() => end(false)}
    onPointerCancel={() => end(false)}
    onKeyDown={(event) => {
      if (!layout.current) return;
      const current = readMetrics(layout.current, side);
      let next: number;
      switch (event.key) {
        case 'ArrowLeft': next = current.width - 16 * direction; break;
        case 'ArrowRight': next = current.width + 16 * direction; break;
        case 'Home': next = current.min; break;
        case 'End': next = current.max; break;
        default: return;
      }
      event.preventDefault();
      resize(constrain(next, current));
    }} />;
}
