import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { extractCssTokens } from './css-tokens';

const names = ['ink','forest','forest-raised','rule','cream','cream-muted','saffron','saffron-soft','emerald','terracotta'] as const;
const css = readFileSync('src/app/globals.css','utf8');
const tokens = extractCssTokens(css, names);
const pairs = [
  ['cream','ink',4.5],['cream','forest',4.5],['cream-muted','ink',4.5],['cream-muted','forest',4.5],
  ['ink','saffron',4.5],['ink','emerald',4.5],['ink','terracotta',4.5],['saffron-soft','forest',4.5],
  ['saffron','ink',3],['emerald','ink',3],['terracotta','ink',3],
] as const;
describe('design token contrast', () => {
  for (const [fg,bg,min] of pairs) {
    const ratio = contrastRatio(tokens[fg], tokens[bg]);
    it(fg + ' on ' + bg + ': ' + ratio.toFixed(2) + ':1 (minimum ' + min + ':1)', () => expect(ratio).toBeGreaterThanOrEqual(min));
  }
  it('rule on ink: ' + contrastRatio(tokens.rule,tokens.ink).toFixed(2) + ':1 (informational)', () => expect(contrastRatio(tokens.rule,tokens.ink)).toBeGreaterThan(0));
  it('keeps legacy aliases mapped to their replacement tokens', () => {
    const aliases = [['slab','forest'],['slab-raised','forest-raised'],['bone','cream'],['bone-muted','cream-muted'],['ember','saffron'],['jade','emerald'],['rose','terracotta'],['brass','saffron-soft']] as const;
    for (const [alias,target] of aliases) expect(css).toMatch(new RegExp('--color-' + alias + ':\\s*var\\(--color-' + target + '\\)'));
  });
});
