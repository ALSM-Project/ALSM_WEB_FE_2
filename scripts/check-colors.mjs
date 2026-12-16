
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('../', import.meta.url));
const shared = ['src/theme/brand.css', 'design-colors.js'];
const normalized = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const fingerprint = (directory) => createHash('sha256')
  .update(shared.map((file) => normalized(path.join(directory, file))).join('\n'))
  .digest('hex');
const expectedFingerprint = '73233d5d6fc1d773e3564f672978a0ada7cb378a0ef1914776428be693756c1a';
const actual = fingerprint(root);
const problems = [];
if (actual !== expectedFingerprint) problems.push('Shared palette differs from the reviewed foundation fingerprint: ' + actual);
for (const name of ['ALSM_WEB_FE_1', 'ALSM_WEB_FE_2', 'ALSM_WEB_FE_3']) {
  const sibling = path.resolve(root, '..', name);
  if (fs.existsSync(path.join(sibling, shared[0])) && fingerprint(sibling) !== actual) {
    problems.push(name + ' has a different shared foundation or Tailwind adapter.');
  }
}


const controlColor = /\b(?:[\w\[\]=.-]+:)*(?:bg|text|ring|outline|border|accent|fill|stroke)-(?:blue|sky|indigo|cyan|teal|azure)-\d{2,3}\b|\b(?:[\w-]+:)*(?:bg|text|ring|outline|border|accent|fill|stroke)-\[#[a-f\d]{3,8}\]/gi;
const brandLiteral = /#(?:0652cc|0052cc|2563eb|1d4ed8|244a70|1b3856|13283e|14263f|13263f|254563|1c3552)\b/i;
const primaryVariant = /\bprimary:\s*(?:['"]|$)|\b(?:primaryButton|primaryCta)\s*[:=]/i;
const protectedToken = /--(?:background|foreground|card(?:-foreground)?|popover(?:-foreground)?|muted(?:-foreground)?|(?:sidebar|header|content)-(?:background|foreground)|alsm-(?:workspace-bg|card-bg|header-bg|bg|surface|text-muted|text))\s*:\s*var\(--brand-(?:subtle|surface)\b/i;
const portal = Number(path.basename(path.resolve(root)).match(/ALSM_WEB_FE_(\d)$/)?.[1]);
const portalCss = normalized(path.join(root, 'src/theme/portal.css'));
if (portal && !portalCss.includes('--sidebar-background-rgb: var(--' +
    (portal === 2 ? 'brand-primary-rgb' : 'color-surface-rgb') + ');')) {
  problems.push('Sidebar background does not match the portal theme.');
}
function* files(folder) {
  if (!fs.existsSync(folder)) return;
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const local = path.join(folder, entry.name);
    if (entry.isDirectory()) yield* files(local);
    else if (/\.(?:[cm]?[jt]sx?|[ls]?[cs]ss|svg|html)$/.test(local)) yield local;
  }
}
let checked = 0;
function checkFile(absolute) {
  const file = path.relative(root, absolute).split(path.sep).join('/');
  if (/(?:\.test\.|\.spec\.|\/__tests__\/|\/__mocks__\/|\/test\/|\/tests\/)/.test(file)) return;
  if (shared.includes(file)) return;
  // The exported customer template has its own palette.
  if (file === 'src/features/conversion/services/export.service.ts') return;
  checked++;
  const lines = normalized(absolute).split('\n');
  let cssSelector = '';
  for (const [index, line] of lines.entries()) {
    if (/^\s*(?:\/\/|\/\*|\*|\{\/\*)/.test(line)) continue;
    if (protectedToken.test(line)) problems.push(file + ':' + (index + 1) + ': structural token bound to a brand tint');
    if (/\.(?:css|scss)$/.test(file)) {
      if (line.includes('{')) cssSelector = line.slice(0, line.indexOf('{'));
      if (/\.alsm-(?:mobile-)?cta(?:-btn)?(?::(?:hover|active))?\s*$/.test(cssSelector)
          && /background(?:-color)?\s*:/.test(line) && brandLiteral.test(line)) {
        problems.push(file + ':' + (index + 1) + ': CTA background must use a brand token');
      }
      continue;
    }
    const previous = lines[index - 1] ?? '';
    const explicitPrimary = primaryVariant.test(line) || /\bprimary:\s*$/.test(previous);
    const primaryClasses = /bg-(?:blue|sky|indigo|cyan|teal|azure)-(?:[5-9]\d\d)\b/.test(line)
      && /text-white\b/.test(line) && /(?:<button\b|<Link\b|<a\b)/.test(line);
    for (const [token] of line.matchAll(controlColor)) {
      if ((!explicitPrimary && !primaryClasses) || (!brandLiteral.test(token) && token.includes('-[#'))) continue;
      problems.push(file + ':' + (index + 1) + ': ' + token + ' in a primary control');
    }
  }
}
for (const file of [
  ...files(path.join(root, 'src')),
  ...files(path.join(root, 'public')),
  path.join(root, 'index.html'),
  path.join(root, 'tailwind.config.js'),
]) checkFile(file);

function luminance(rgb) {
  return rgb.map((value) => value / 255).map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  ).reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
}
const values = new Map([...normalized(path.join(root, shared[0])).matchAll(/--([\w-]+)-rgb:\s*(\d+)\s+(\d+)\s+(\d+);/g)]
  .map(([,key,...rgb]) => [key, rgb.map(Number)]));
const ratios = [
  ['brand-foreground', 'brand-primary', 4.5],
  ['brand-foreground', 'brand-hover', 4.5],
  ['brand-foreground', 'brand-active', 4.5],
  ['brand-accent', 'color-surface', 4.5],
  ['brand-accent', 'brand-subtle', 4.5],
  ['color-text-secondary', 'color-background', 4.5],
  ['brand-primary', 'brand-subtle', 4.5],
  ['brand-light', 'brand-primary', 4.5],
  ['brand-muted', 'color-surface', 3],
  ['color-success', 'color-success-subtle', 4.5],
  ['color-warning', 'color-warning-subtle', 4.5],
  ['color-danger', 'color-danger-subtle', 4.5],
];
for (const [fg, bg, min] of ratios) {
  const [a, b] = [fg, bg].map((token) => values.has(token) ? luminance(values.get(token)) : NaN);
  const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  if (!(ratio >= min)) problems.push(fg + ' against ' + bg + ': ' + ratio.toFixed(2) + ' < ' + min);
}
console.log('Scanned ' + checked + ' files for structural mappings and primary control colors.');
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Color consistency and ' + ratios.length + ' contrast pairs passed.');
}

