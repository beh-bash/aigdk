import { SaxesParser } from 'saxes';

const svgNamespace = 'http://www.w3.org/2000/svg';
const elements = new Set(('svg g path circle ellipse line polyline polygon rect defs title desc ' +
  'linearGradient radialGradient stop clipPath mask filter feOffset feGaussianBlur feColorMatrix feMerge feMergeNode').split(' '));
const attributes = new Set(('viewBox width height x y x1 y1 x2 y2 cx cy r rx ry fx fy fr d points transform ' +
  'id version baseProfile enable-background t role aria-hidden preserveAspectRatio fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin ' +
  'stroke-dasharray stroke-dashoffset stroke-miterlimit stroke-opacity clip-path clip-rule mask opacity vector-effect ' +
  'gradientUnits gradientTransform spreadMethod offset stop-color stop-opacity clipPathUnits maskUnits maskContentUnits ' +
  'filter filterUnits dy in result stdDeviation values').split(' '));
const referenceAttributes = new Set(['fill', 'stroke', 'clip-path', 'mask', 'filter']);
const localPaint = /^url\(#[a-zA-Z_][\w.-]*\)$/;

export function validateIconSvg(data: Uint8Array) {
  if (!data.byteLength || data.byteLength > 256 * 1024) throw new Error('Choose an SVG up to 256 KB.');
  const input = new TextDecoder('utf-8', { fatal: true }).decode(data);
  const parser = new SaxesParser({ xmlns: true });
  let depth = 0;
  const unsupported = () => { throw new Error('Use a static SVG with an SVG namespace and viewBox. External references, scripts, and embedded styles are unsupported.'); };
  parser.on('xmldecl', ({ encoding }) => { if (encoding && encoding.toLowerCase() !== 'utf-8') unsupported(); });
  parser.on('doctype', unsupported);
  parser.on('processinginstruction', unsupported);
  parser.on('opentag', (tag) => {
    if (tag.uri !== svgNamespace || tag.prefix || !elements.has(tag.local) || depth++ > 64) unsupported();
    if (depth === 1) {
      const bounds = tag.attributes.viewBox?.value.trim().split(/[\s,]+/).map(Number);
      if (tag.local !== 'svg' || bounds?.length !== 4 || !bounds.every(Number.isFinite) || bounds[2]! <= 0 || bounds[3]! <= 0) unsupported();
    }
    for (const { name, uri, value } of Object.values(tag.attributes)) {
      if (name === 'xmlns' && value === svgNamespace) continue;
      if (uri || !attributes.has(name)) unsupported();
      if (referenceAttributes.has(name) && /[()\\]/.test(value) && !localPaint.test(value) &&
          !/^(?:rgb|rgba|hsl|hsla|oklch|oklab)\([\d.,%+\s/-]+\)$/i.test(value)) unsupported();
    }
  });
  parser.on('closetag', () => { depth--; });
  parser.write(input).close();
}
