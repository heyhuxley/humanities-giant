import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findDataAttributeEmitters } from './import-boundaries';

type SourceFile = Readonly<{ path: string; source: string }>;
function sourceFiles(directory: string): SourceFile[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (!/\.(?:ts|tsx)$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return [];
    return [{ path: path.replaceAll('\\', '/'), source: readFileSync(path, 'utf8') }];
  });
}

const sources = [...sourceFiles('src/app'), ...sourceFiles('src/components')];

describe('player hook uniqueness', () => {
  it.each([
    ['data-stage="question"', '[data-stage="question"]'],
    ['data-stage="amount"', '[data-stage="amount"]'],
    ['data-stage="countdown-bar"', '[data-stage="countdown-bar"]'],
    ['data-stage="lifeline-result"', '[data-stage="lifeline-result"]'],
    ['data-stage="spotlight"', '[data-stage="spotlight"]'],
    ['data-stage="numeral"', '[data-stage="numeral"]'],
    ['data-lifeline="phone"', '[data-lifeline="phone"]'],
    ['data-lifeline="audience"', '[data-lifeline="audience"]'],
    ['data-lifeline="fifty_fifty"', '[data-lifeline="fifty_fifty"]'],
  ])('has exactly one source file for %s', (_name, selector) => {
    const emitters = findDataAttributeEmitters(selector, sources);
    expect(new Set(emitters.map((emitter) => emitter.filePath)).size).toBe(1);
  });

  it.each(['[data-ladder-row]', '[data-bar]', '[data-slab]'])('keeps an emitter for %s', (selector) => {
    expect(findDataAttributeEmitters(selector, sources).length).toBeGreaterThan(0);
  });

  it('ignores comments and different values while detecting duplicate emitters', () => {
    const fake: SourceFile[] = [
      { path: 'src/components/a.tsx', source: '<p data-stage="question" />' },
      { path: 'src/components/b.tsx', source: '<p data-stage="other" />' },
      { path: 'src/components/c.tsx', source: '// <p data-stage="question" />' },
    ];
    expect(findDataAttributeEmitters('[data-stage="question"]', fake)).toHaveLength(1);
    fake.push({ path: 'src/components/d.tsx', source: '<p data-stage="question" />' });
    expect(new Set(findDataAttributeEmitters('[data-stage="question"]', fake).map((emitter) => emitter.filePath)).size).toBe(2);
  });

  it('contains no GiantNumeral references after removing the unused component', () => {
    expect(sources.some((file) => file.source.includes('GiantNumeral'))).toBe(false);
  });

  it('keeps audience bars vertical and bottom-origin inside the no-preference block', () => {
    const css = readFileSync('src/app/globals.css', 'utf8');
    const match = css.match(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{([\s\S]*?)\n\}/);
    expect(match?.[1]).toMatch(/\[data-bar\]\s*\{\s*transform-origin:\s*center bottom\s*;/);
    const steps = readFileSync('src/components/motion/motion-steps.ts', 'utf8');
    const audience = steps.match(/export function audienceResultSteps\(\)[\s\S]*?\n\}/)?.[0] ?? '';
    expect(audience).toContain('scaleY: 0');
    expect(audience).not.toContain('scaleX');
  });
});
