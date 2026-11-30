import { useEffect, useRef, useState } from 'react';
import { clampNavigationWidth, maxNavigationWidth, minNavigationWidth, useStudio } from './studio-store.ts';

export function NavigationResizer() {
  const width = useStudio((state) => state.navigationWidth);
  const resize = useStudio((state) => state.actions.resizeNavigation);
  const dragging = useRef<{ start: number; layout: HTMLElement; width: number }>(null);
  const [preview, setPreview] = useState<number>();
  useEffect(() => () => {
    dragging.current?.layout.style.removeProperty('--navigation-drag-width');
  }, []);

  function end(commit: boolean) {
    const drag = dragging.current;
    if (!drag) return;
    dragging.current = null;
    if (commit) resize(drag.width);
    drag.layout.style.removeProperty('--navigation-drag-width');
    setPreview(undefined);
  }

  return <div className="navigation-resizer" role="separator" aria-orientation="vertical"
    aria-label="Resize workspace sidebar" aria-controls="workspace-sidebar" tabIndex={0}
    aria-valuemin={minNavigationWidth} aria-valuemax={maxNavigationWidth} aria-valuenow={preview ?? width}
    data-resizing={preview !== undefined}
    onPointerDown={(event) => {
      if (event.button !== 0 || !event.isPrimary) return;
      const layout = event.currentTarget.closest<HTMLElement>('.studio-layout');
      if (!layout) return;
      dragging.current = { start: event.clientX, layout, width };
      event.currentTarget.setPointerCapture(event.pointerId);
      setPreview(width);
    }}
    onPointerMove={(event) => {
      const drag = dragging.current;
      if (!drag) return;
      drag.width = clampNavigationWidth(width + event.clientX - drag.start);
      drag.layout.style.setProperty('--navigation-drag-width', drag.width + 'px');
      setPreview(drag.width);
    }}
    onPointerUp={() => end(true)}
    onLostPointerCapture={() => end(false)}
    onPointerCancel={() => end(false)}
    onKeyDown={(event) => {
      switch (event.key) {
        case 'ArrowLeft': resize(width - 16); break;
        case 'ArrowRight': resize(width + 16); break;
        case 'Home': resize(minNavigationWidth); break;
        case 'End': resize(maxNavigationWidth); break;
        default: return;
      }
      event.preventDefault();
    }} />;
}
