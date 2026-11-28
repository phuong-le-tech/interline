import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = import.meta.dirname;
const tokenFiles = new Set(['tokens.css', 'fonts.css']);

function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(css|tsx?)$/.test(entry.name) && !/\.test\./.test(entry.name) && !tokenFiles.has(entry.name) ? [path] : [];
  });
}

describe('design tokens are the only source of colour and type', () => {
  const files = sources(root);
  const offenders = (pattern: RegExp) => files.flatMap((file) => (readFileSync(file, 'utf8').match(pattern) ?? []).map((hit) => `${file.slice(root.length + 1)}: ${hit}`));

  it('has no colour literal outside tokens.css', () => {
    expect(offenders(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color-mix)\(/g)).toEqual([]);
  });
  it('has no font stack outside tokens.css and fonts.css (var(--font-*) only)', () => {
    expect(offenders(/font-family:\s*(?!var\()\S[^;]*/g)).toEqual([]);
  });
  it('has no hard-coded radius or shadow in styles.css', () => {
    expect(offenders(/border-radius:\s*\d|box-shadow:\s*(?!var\()(?!none)\S[^;]*/g)).toEqual([]);
  });
});

/** The audit_ui-style contrast check for the new tokens (docs/DESIGN-SYSTEM.md section 3 "Measured contrast"). */
describe('token contrast (WCAG 2.1)', () => {
  const css = readFileSync(join(root, 'tokens.css'), 'utf8');
  const raw: Record<string, string> = {};
  for (const [, name, value] of css.matchAll(/(--[\w-]+):\s*([^;]+);/g)) raw[name] ??= value.trim();
  const resolve = (value: string): string => value.replace(/var\((--[\w-]+)\)/g, (_, name: string) => resolve(raw[name]));
  type Rgba = [number, number, number, number];
  const parse = (name: string): Rgba => {
    const value = resolve(raw[name]);
    const hex = value.match(/^#([0-9a-f]{6})$/i);
    if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as Rgba;
    const rgba = value.match(/^rgba\(([^)]+)\)$/)!;
    return rgba[1].split(',').map(Number) as Rgba;
  };
  const over = (top: Rgba, base: Rgba): Rgba => [0, 1, 2].map((i) => top[i] * top[3] + base[i] * (1 - top[3])).concat(1) as Rgba;
  const luminance = ([r, g, b]: Rgba) => [r, g, b].map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a: Rgba, b: Rgba) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const flat = (name: string, base = '--surface') => over(parse(name), parse(base));

  const text: [string, string, Rgba, Rgba][] = [
    ['muted on bg', '', parse('--muted'), parse('--bg')],
    ['muted on surface', '', parse('--muted'), parse('--surface')],
    ['fg on bg', '', parse('--fg'), parse('--bg')],
    ['human-ink on surface', '', parse('--human-ink'), parse('--surface')],
    ['annotation-ink on surface', '', parse('--annotation-ink'), parse('--surface')],
    ['petrol on surface', '', parse('--petrol'), parse('--surface')],
    ['petrol on tint (citation)', '', parse('--petrol'), parse('--tint')],
    ['petrol on petrol-tint', '', parse('--petrol'), flat('--petrol-tint')],
    ['signal on surface', '', parse('--signal'), parse('--surface')],
    ['signal on signal-tint', '', parse('--signal'), flat('--signal-tint')],
    ['ochre-ink on surface', '', parse('--ochre-ink'), parse('--surface')],
    ['ochre-ink on ochre-tint', '', parse('--ochre-ink'), flat('--ochre-tint')],
    ['ochre-ink on bg-level ochre-tint', '', parse('--ochre-ink'), flat('--ochre-tint', '--bg')],
    ['indigo on surface', '', parse('--indigo'), parse('--surface')],
    ['indigo on indigo-tint', '', parse('--indigo'), flat('--indigo-tint')],
    ['fg on neutral-tint (banner)', '', parse('--fg'), flat('--neutral-tint')],
    ['on-fill on fg (primary button)', '', parse('--on-fill'), parse('--fg')],
    ['on-fill on signal (destructive confirm)', '', parse('--on-fill'), parse('--signal')],
  ];
  it.each(text)('%s clears 4.5:1', (_name, _unused, foreground, background) => {
    expect(ratio(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });
  it('the focus ring clears 3:1 on both canvases (UI boundary)', () => {
    expect(ratio(parse('--focus-ring'), parse('--bg'))).toBeGreaterThanOrEqual(3);
    expect(ratio(parse('--focus-ring'), parse('--surface'))).toBeGreaterThanOrEqual(3);
  });
  it('raw ochre fails on its tint, which is why chips use ochre-ink', () => {
    expect(ratio(parse('--ochre'), flat('--ochre-tint'))).toBeLessThan(4.5);
  });
});
