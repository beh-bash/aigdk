type CropTargetFactory = {
  fromElement(element: Element): Promise<object>;
};

export function canCaptureWorkspace(): boolean {
  const browser = globalThis as typeof globalThis & { CropTarget?: CropTargetFactory };
  return !!browser.CropTarget?.fromElement && !!navigator.mediaDevices?.getDisplayMedia;
}

export async function captureWorkspace(element: HTMLElement, signal: AbortSignal): Promise<Blob> {
  const { CropTarget } = globalThis as typeof globalThis & { CropTarget?: CropTargetFactory };
  if (!CropTarget?.fromElement || !navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('Workspace capture requires a browser with Region Capture.');
  }
  const options = {
    video: { displaySurface: 'browser' },
    audio: false,
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
    surfaceSwitching: 'exclude',
    monitorTypeSurfaces: 'exclude',
  } as const;
  const stream = await navigator.mediaDevices.getDisplayMedia(options);
  const video = document.createElement('video');
  try {
    signal.throwIfAborted();
    const track = stream.getVideoTracks()[0] as (MediaStreamTrack & {
      cropTo?(target: object): Promise<void>;
    }) | undefined;
    if (!track?.cropTo || track.getSettings().displaySurface !== 'browser') {
      throw new Error('Select the current Studio tab to capture its workspace.');
    }
    // Region Capture includes anything painted over the target rectangle.
    element.setAttribute('data-capturing-workspace', '');
    const frameSignal = AbortSignal.any([signal, AbortSignal.timeout(8000)]);
    await waitForWorkspacePaint(frameSignal);
    const target = await CropTarget.fromElement(element);
    try { await track.cropTo(target); }
    catch { throw new Error('Select the current Studio tab to capture its workspace.'); }

    signal.throwIfAborted();
    video.muted = true;
    video.srcObject = stream;
    // Wait for a cropped video frame before reading its pixels.
    frameSignal.throwIfAborted();
    await new Promise<void>((resolve, reject) => {
      const frame = video.requestVideoFrameCallback(() => {
        frameSignal.removeEventListener('abort', cancel);
        resolve();
      });
      function cancel() {
        video.cancelVideoFrameCallback(frame);
        reject(frameSignal.reason);
      }
      frameSignal.addEventListener('abort', cancel, { once: true });
      void video.play().catch((error: unknown) => {
        video.cancelVideoFrameCallback(frame);
        frameSignal.removeEventListener('abort', cancel);
        reject(error);
      });
    });
    signal.throwIfAborted();
    return await encodeScreenshot(video, video.videoWidth, video.videoHeight);
  } finally {
    element.removeAttribute('data-capturing-workspace');
    stream.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  }
}

function waitForWorkspacePaint(signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        signal.removeEventListener('abort', cancel);
        resolve();
      });
    });
    function cancel() {
      cancelAnimationFrame(frame);
      reject(signal.reason);
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}

async function encodeScreenshot(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  if (!width || !height) throw new Error('The Studio workspace did not produce a capture frame.');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare the workspace screenshot.');
  let scale = Math.min(1, 1600 / width, 1000 / height);
  for (let attempt = 0; attempt < 4; attempt++, scale *= .8) {
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    for (const quality of [.82, .72, .62, .52]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob?.type === 'image/jpeg' && blob.size <= 512 * 1024) return blob;
    }
  }
  throw new Error('Could not prepare a workspace screenshot small enough to attach.');
}
