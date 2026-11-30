import type { Application, Texture } from 'pixi.js';
import { useEffect, useRef } from 'react';

export function ScenePlate({ source }: { source: string }) {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = layer.current;
    let app: Application | undefined;
    let disposed = false;
    let initialized = false;

    function destroy() {
      if (initialized) {
        app?.destroy({ removeView: true }, { children: true });
        initialized = false;
      }
    }

    async function render() {
      try {
        const { Application, Assets, Sprite } = await import('pixi.js');
        if (disposed) return;
        app = new Application();
        await app.init({ width: 1280, height: 720, autoStart: false });
        initialized = true;
        if (disposed) {
          destroy();
          return;
        }
        const texture = await Assets.load<Texture>(source);
        if (disposed || !target) return;
        const sprite = new Sprite(texture);
        sprite.anchor.set(0.5);
        sprite.position.set(app.screen.width / 2, app.screen.height / 2);
        sprite.scale.set(Math.max(app.screen.width / texture.width, app.screen.height / texture.height));
        app.stage.addChild(sprite);
        app.render();
        target.append(app.canvas);
      } catch {
        // The image underneath remains available if the renderer cannot start.
        destroy();
      }
    }

    void render();
    return () => {
      disposed = true;
      destroy();
    };
  }, [source]);

  return (
    <>
      <img className="scene-background" src={source}
        alt="A coastal station with a desk beside the window and a steel door on the right." />
      <div className="scene-renderer" ref={layer} aria-hidden="true" />
    </>
  );
}
