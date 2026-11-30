import { z } from 'zod';

export const imageShot = z.enum(['scene', 'face', 'full', 'outfit', 'prop', 'prop-reference', 'location']);
export const imageRatio = z.enum(['4:4', '4:3', '16:9', '21:9', '3:4', '9:16', '1:1']);

type Shot = z.infer<typeof imageShot>;
type Ratio = z.infer<typeof imageRatio>;

const framing: Record<Shot, string> = {
  scene: 'Show one readable moment from a single viewpoint. Keep enough of the setting in frame to locate the action. Make important hands, objects, and supporting surfaces easy to distinguish.',
  face: 'Frame an eye-level head-and-shoulders reference. Keep the entire head and hair silhouette, both shoulders, and a little headroom in view. Make identifying features easy to read.',
  full: 'Show the complete figure from head to shoes with space at both ends. Give the subject a natural stance with clear balance, a legible silhouette, and readable hands.',
  outfit: 'Use a front or three-quarter view that shows the full outfit, including shoes. Make the fit, layers, seams, and materials legible while preserving the wearer’s established likeness and build.',
  prop: 'Show the whole object as an isolated gameplay cutout on a genuinely transparent background. Preserve its proportions, material, and distinguishing marks. Leave clear edges and use no cast shadow outside the object.',
  'prop-reference': 'Show the whole object with its proportions, material, finish, and distinguishing marks intact. Use a neutral backdrop or its established setting, and use a three-quarter view when it explains the construction.',
  location: 'Frame a view that makes the layout, entrances, surfaces, and important landmarks legible. Preserve established distances and sight lines.',
};

const defaultRatios: Partial<Record<Shot, Ratio>> = {
  face: '3:4',
  full: '3:4',
  outfit: '3:4',
  prop: '4:4',
  'prop-reference': '4:4',
};

export function buildImagePrompt(
  brief: string,
  { direction, shot, ratio, tall }: { direction?: string; shot?: Shot; ratio?: Ratio; tall?: boolean } = {},
): string {
  const details = brief.trim();
  if (!details) throw new Error('The image brief must describe the requested shot or edit.');
  if (tall && shot !== 'full' && shot !== 'outfit') {
    throw new Error('--tall applies to full-body and worn outfit references.');
  }

  const sections = [details];
  if (shot) sections.push(framing[shot]);
  const canvas = ratio ?? (tall ? '9:16' : shot && defaultRatios[shot]);
  if (canvas === '4:4' || canvas === '1:1') sections.push('Frame for a square canvas, 4:4 (1:1).');
  else if (canvas) sections.push(`Frame for a ${canvas} canvas (width:height).`);
  if (direction?.trim()) sections.push(direction.trim());
  return sections.join('\n\n');
}
