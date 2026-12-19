export type RGB = Readonly<{
  r: number;
  g: number;
  b: number;
}>;

function clampChannel(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > 255) {
    throw new Error('Invalid RGB channel');
  }
  return value;
}

export function hexToRgb(hex: string): RGB {
  const normalized = hex.trim();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(normalized);
  if (!match) throw new Error('Invalid hex colour');

  const digits = match[1].length === 3
    ? [...match[1]].map((digit) => `${digit}${digit}`).join('')
    : match[1];

  return {
    r: clampChannel(Number.parseInt(digits.slice(0, 2), 16)),
    g: clampChannel(Number.parseInt(digits.slice(2, 4), 16)),
    b: clampChannel(Number.parseInt(digits.slice(4, 6), 16)),
  };
}

export function relativeLuminance(rgb: RGB): number {
  const channel = (value: number): number => {
    const normalized = clampChannel(value) / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const luminanceA = relativeLuminance(hexToRgb(hexA));
  const luminanceB = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(luminanceA, luminanceB);
  const darker = Math.min(luminanceA, luminanceB);
  return (lighter + 0.05) / (darker + 0.05);
}
