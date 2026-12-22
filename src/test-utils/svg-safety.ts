export function checkSvg(input: { name: string; content: string; budgetBytes?: number }): string[] {
  const { content, budgetBytes = 100000 } = input;
  const problems: string[] = [];
  const add = (problem: string) => { if (!problems.includes(problem)) problems.push(problem); };
  const startsWithSvg = content.replace(/^\uFEFF?\s*(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*)*/i, '').startsWith('<svg');
  if (!startsWithSvg) add('content does not start with an <svg> element');
  if (new TextEncoder().encode(content).byteLength > budgetBytes) add('file exceeds byte budget');
  const checks: [RegExp, string][] = [
    [/<script\b/i, 'script element'],
    [/<foreignobject\b/i, 'foreignObject element'],
    [/\son[a-z]+\s*=/i, 'event handler attribute'],
    [/javascript:/i, 'javascript URL'],
    [/data:text\/html/i, 'HTML data URL'],
    [/<iframe\b/i, 'iframe element'],
    [/<embed\b/i, 'embed element'],
    [/<object\b/i, 'object element'],
  ];
  for (const [pattern, message] of checks) if (pattern.test(content)) add(message);
  for (const match of content.matchAll(/\b(?:href|src)\s*=\s*(["'])(.*?)\1/gi)) {
    if (!match[2]?.startsWith('#')) add('non-internal href or src');
  }
  const withoutNamespaces = content
    .replace(/http:\/\/www\.w3\.org\/2000\/svg/gi, '')
    .replace(/http:\/\/www\.w3\.org\/1999\/xlink/gi, '');
  if (/https?:\/\/|\/\//i.test(withoutNamespaces)) add('external URL');
  for (const match of content.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)) {
    if (/@import\b/i.test(match[1] ?? '') || /url\(\s*["']?(?:https?:|\/\/)/i.test(match[1] ?? '')) {
      add('external style reference');
    }
  }
  return problems;
}
