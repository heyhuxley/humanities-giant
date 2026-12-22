import { describe, expect, it } from 'vitest';
import { extractCssTokens } from './css-tokens';
describe('extractCssTokens', () => {
  it('reads @theme definitions', () => { expect(extractCssTokens('@theme { --color-ink: #0C1512; }', ['ink'])).toEqual({ ink: '#0C1512' }); });
  it('rejects malformed values', () => { expect(() => extractCssTokens('@theme { --color-ink: #12345; }', ['ink'])).toThrow('Malformed'); });
  it('rejects missing tokens', () => { expect(() => extractCssTokens('', ['ink'])).toThrow('Missing'); });
  it('rejects duplicate definitions', () => { expect(() => extractCssTokens('--color-ink: #000000; --color-ink: #FFFFFF;', ['ink'])).toThrow('Duplicate'); });
});
