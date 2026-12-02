export const mediaTypes = {
  image: new Map([
    ['.avif', 'image/avif'], ['.gif', 'image/gif'], ['.jpeg', 'image/jpeg'],
    ['.jpg', 'image/jpeg'], ['.png', 'image/png'], ['.svg', 'image/svg+xml'], ['.webp', 'image/webp'],
  ]),
  audio: new Map([
    ['.m4a', 'audio/mp4'], ['.mp3', 'audio/mpeg'], ['.ogg', 'audio/ogg'],
    ['.opus', 'audio/ogg'], ['.wav', 'audio/wav'], ['.webm', 'audio/webm'],
  ]),
};

export const maxUploadBytes = 20 * 1024 * 1024;
export const maxSvgBytes = 256 * 1024;

export function uploadKind(extension: string) {
  return mediaTypes.image.has(extension) ? 'image' : mediaTypes.audio.has(extension) ? 'audio' : undefined;
}

export function uploadSizeError(extension: string, size: number) {
  if (!size) return 'The selected file is empty.';
  if (extension === '.svg' && size > maxSvgBytes) return 'Choose an SVG up to 256 KB.';
  if (size > maxUploadBytes) return 'Choose a file up to 20 MB.';
}
