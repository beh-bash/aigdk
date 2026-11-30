import { expect, test } from 'vitest';
import { buildImagePrompt } from './image-prompt.ts';
import { getVisualLook } from './visual-look.ts';

test('adds the chosen look and framing after the brief', async () => {
  const brief = '  A porter steadies a parcel. Image 1 anchors the outfit.  ';
  const { direction } = await getVisualLook('casual-photo');
  const prompt = buildImagePrompt(brief, { shot: 'scene', direction });
  expect(prompt.startsWith(brief.trim())).toBe(true);
  expect(prompt).toContain('single viewpoint');
  expect(prompt).toContain('candid photograph');
  expect(prompt).toContain('contact shadows');
});

test('supports a self-contained brief with or without framing help', () => {
  const brief = 'An ink wash study of a brass key.';
  expect(buildImagePrompt(brief)).toBe(brief);
  const prompt = buildImagePrompt(brief, { shot: 'prop' });
  expect(prompt).toContain('whole object');
  expect(prompt).toContain('4:4 (1:1)');
  expect(prompt).not.toContain('photograph');
});

test('uses portrait defaults and honors explicit canvases for props and outfits', () => {
  const brief = 'An approved reference.';
  expect(buildImagePrompt(brief, { shot: 'face' })).toContain('3:4 canvas');
  expect(buildImagePrompt(brief, { shot: 'full' })).toContain('3:4 canvas');
  expect(buildImagePrompt(brief, { shot: 'outfit', tall: true })).toContain('9:16 canvas');
  expect(buildImagePrompt(brief, { shot: 'prop', ratio: '21:9' })).toContain('21:9 canvas');
  expect(buildImagePrompt(brief, { shot: 'prop', ratio: '3:4' })).toContain('3:4 canvas');
  expect(() => buildImagePrompt(brief, { shot: 'prop', tall: true })).toThrow('--tall applies');
});

test('rejects a blank brief', () => {
  expect(() => buildImagePrompt(' \n')).toThrow('image brief');
});
