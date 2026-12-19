export type ArtAssetCheckInput = Readonly<{
  name: string;
  content: string;
}>;

export function checkArtAsset({ name, content }: ArtAssetCheckInput): string[] {
  const violations: string[] = [];
  const lower = content.toLowerCase();
  const size = Buffer.byteLength(content, 'utf8');

  const budget = name.toLowerCase().endsWith('emblem.svg')
    ? 60000
    : name.toLowerCase().endsWith('giant.svg')
      ? 250000
      : 100000;
  if (size > budget) violations.push('size');
  if (/<!?\s*script/i.test(content) || /<script/i.test(content)) violations.push('script');
  if (/foreignObject/i.test(content)) violations.push('foreignObject');
  if (/\son[a-z]+\s*=/i.test(content)) violations.push('event');
  if (/javascript:/i.test(lower)) violations.push('javascript');
  if (/data:text\/html/i.test(lower)) violations.push('data:text/html');
  if (/<(?:iframe|embed|object)\b/i.test(content)) violations.push('embedded-element');
  if (/<(?:href|src)\s*=/i.test(content)) violations.push('unsafe-attribute');
  if (/\/(?:href|src)\s*=\s*["'](?!#)/i.test(content)) violations.push('external-reference');
  if (/(?:href|src)\s*=\s*["'](?!#)/i.test(content)) violations.push('external-reference');

  const withoutNamespaces = content
    .replace(/http:\/\/www\.w3\.org\/2000\/svg/gi, '')
    .replace(/http:\/\/www\.w3\.org\/1999\/xlink/gi, '');
  if (/https?:\/\//i.test(withoutNamespaces) || /\/\//.test(withoutNamespaces)) {
    violations.push('external-url');
  }
  if (/^<style[\s\S]*@import/i.test(content)) violations.push('style-import');
  if (!/^\s*(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg(?:\s|>)/i.test(content)) {
    violations.push('svg-root');
  }

  return [...new Set(violations)];
}
