export function extractCssTokens(source: string, names: readonly string[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const name of names) {
    const pattern = new RegExp('(?:^|[\\s{])--color-' + name + '\\s*:\\s*([^;]+);', 'g');
    const matches = [...source.matchAll(pattern)];
    if (matches.length === 0) throw new Error('Missing token: ' + name);
    if (matches.length > 1) throw new Error('Duplicate token: ' + name);
    const value = matches[0]?.[1]?.trim() ?? '';
    if (!/^#[\da-f]{6}$/i.test(value)) throw new Error('Malformed token: ' + name);
    values[name] = value;
  }
  return values;
}
