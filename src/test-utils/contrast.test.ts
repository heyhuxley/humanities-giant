import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, hexToRgb, relativeLuminance } from './contrast';

describe('contrast helpers', () => {
  it('calculates known and order independent ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 10);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 10);
    expect(contrastRatio('#123456', '#123456')).toBeCloseTo(1, 10);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.4781, 3);
  });

  it('supports short hex and exposes luminance', () => {
    expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(relativeLuminance({ r: 0, g: 0, b: 0 })).toBe(0);
  });

  it('rejects invalid hex and RGB inputs', () => {
    expect(() => hexToRgb('#12')).toThrow();
    expect(() => hexToRgb('123456')).toThrow();
    expect(() => contrastRatio('not-a-colour', '#FFFFFF')).toThrow();
    expect(() => relativeLuminance({ r: 256, g: 0, b: 0 })).toThrow();
  });

  it('meets the DESIGN.md contrast pairs', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
    const tokens = new Map<string, string>();
    for (const match of css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6})/gi)) {
      tokens.set(match[1], match[2]);
    }

    const pair = (foreground: string, background: string, minimum: number) => {
      const foregroundHex = tokens.get(foreground);
      const backgroundHex = tokens.get(background);
      expect(foregroundHex, `${foreground} token`).toBeDefined();
      expect(backgroundHex, `${background} token`).toBeDefined();
      const ratio = contrastRatio(foregroundHex as string, backgroundHex as string);
      expect(ratio, `${foreground} on ${background} (${foregroundHex} on ${backgroundHex})`).toBeGreaterThanOrEqual(minimum);
      return ratio;
    };

    pair('cream', 'ink', 4.5);
    pair('cream', 'forest', 4.5);
    pair('cream-muted', 'ink', 4.5);
    pair('cream-muted', 'forest', 4.5);
    pair('ink', 'saffron', 4.5);
    pair('ink', 'emerald', 4.5);
    pair('ink', 'terracotta', 4.5);
    pair('saffron-soft', 'forest', 4.5);
    pair('saffron', 'ink', 3);
    pair('emerald', 'ink', 3);
    pair('terracotta', 'ink', 3);

    const ruleOnInk = contrastRatio(
      tokens.get('rule') as string,
      tokens.get('ink') as string,
    );
    expect(Number.isFinite(ruleOnInk)).toBe(true);
  });
});
