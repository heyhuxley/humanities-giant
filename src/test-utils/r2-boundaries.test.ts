import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractImports, isClientFile, resolveSpecifier } from './import-boundaries';

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const sourceFiles = (directory: string): { path: string; source: string }[] =>
  readdirSync(join(root, directory), { withFileTypes: true }).flatMap(entry => {
    const path = directory + '/' + entry.name;
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [{ path, source: read(path) }] : [];
  });

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\r\n]/g, ' '));
}

function isInsideNoPreferenceBlock(css: string, offset: number): boolean {
  const source = stripCssComments(css);
  const stack: boolean[] = [];
  let statementStart = 0;
  for (let index = 0; index < source.length && index <= offset; index += 1) {
    const character = source[index];
    if (character === '{') {
      const prelude = source.slice(statementStart, index).trim();
      stack.push((stack.at(-1) ?? false) || /^@media\s*\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)$/i.test(prelude));
      statementStart = index + 1;
    } else if (character === '}') {
      stack.pop();
      statementStart = index + 1;
    } else if (character === ';') {
      statementStart = index + 1;
    }
  }
  return stack.some(Boolean);
}

describe('R2 boundaries', () => {
  it('tracks motion blocks with comment-safe brace matching', () => {
    const css = '/* } @keyframes fake { */ @media (prefers-reduced-motion: no-preference) { @keyframes inside {} .nested { opacity: 1; } } @media (prefers-reduced-motion: reduce) { .other { opacity: 0; } } @media (prefers-reduced-motion: no-preference) { .sibling { transform: none; } }';
    expect(isInsideNoPreferenceBlock(css, css.indexOf('@keyframes inside'))).toBe(true);
    expect(isInsideNoPreferenceBlock(css, css.indexOf('@keyframes fake'))).toBe(false);
    expect(isInsideNoPreferenceBlock(css, css.indexOf('opacity: 1'))).toBe(true);
    expect(isInsideNoPreferenceBlock(css, css.indexOf('opacity: 0'))).toBe(false);
    expect(isInsideNoPreferenceBlock(css, css.lastIndexOf('transform: none'))).toBe(true);
  });
  it('keeps style guide host protected before any other await and disables indexing', () => {
    const page = read('src/app/host/style-guide/page.tsx');
    const functionAt = page.indexOf('export default async function');
    const firstAwait = page.indexOf('await ', functionAt);
    expect(page.slice(firstAwait)).toMatch(/^await requireHost\(\);/);
    expect(page).toMatch(/robots:\s*\{\s*index:\s*false,\s*follow:\s*false/);
  });
  it('keeps player and join pages from importing the host style guide', () => {
    const files = sourceFiles('src/app');
    const violations = files.filter(file => file.path.startsWith('src/app/play/') || file.path.startsWith('src/app/join/'))
      .flatMap(file => extractImports(file.source).filter(specifier => resolveSpecifier(specifier, file.path).includes('src/app/host/style-guide')));
    expect(violations).toEqual([]);
  });
  it('keeps stage sources presentation-only and client directives constrained', () => {
    const files = sourceFiles('src/components/stage').filter(file => !/\.test\.tsx?$/.test(file.path));
    const banned = /\b(?:correctIndex|correct_index|hintIsCorrect|session_private|question_answers|participant_id)\b/i;
    expect(files.filter(file => banned.test(file.source)).map(file => file.path)).toEqual([]);
    const audiencePoll = files.find(file => file.path === 'src/components/stage/audience-poll.tsx');
    expect(audiencePoll).toBeDefined();
    expect(audiencePoll?.source).not.toMatch(/\b(?:data|props)\.(?:votes|voteCounts)\b|\b(?:votes|voteCounts)\s*[:=]/i);
    expect(files.filter(file => isClientFile(file.source)).map(file => file.path)).toEqual(['src/components/stage/giant-backdrop.tsx']);
  });
  it('keeps literal colours out of app and component TypeScript', () => {
    const files = [...sourceFiles('src/app'), ...sourceFiles('src/components')];
    const rawColorFiles = files.filter(file => {
      const rawColors = file.source.match(/#[\da-f]{3,8}\b|\brgb\s*\(|\bhsl\s*\(/gi) ?? [];
      const documentedViewportColor = file.path === 'src/app/layout.tsx' &&
        rawColors.length === 1 && rawColors[0] === '#12100E' &&
        /themeColor\s*:\s*["']#12100E["']/.test(file.source);
      return rawColors.length > 0 && !documentedViewportColor;
    });
    expect(rawColorFiles.map(file => file.path)).toEqual([]);
  });
  it('keeps motion declarations inside reduced-motion opt-in blocks', () => {
    const css = read('src/app/globals.css');
    const motionProperties = /\b(?:transition|transition-property|animation)\s*:[^;{}]*(?:opacity|transform|stroke-dashoffset|stroke)[^;{}]*;/g;
    const keyframes = [...css.matchAll(/@keyframes\b/g)];
    for (const match of keyframes) {
      expect(isInsideNoPreferenceBlock(css, match.index ?? 0), 'every keyframes declaration').toBe(true);
    }
    for (const match of css.matchAll(motionProperties)) {
      const declaration = match[0];
      const isSharedPressException = declaration.includes('transition:') && declaration.includes('.press');
      const isMotionRunningException = declaration.includes('data-motion-running');
      expect(isSharedPressException || isMotionRunningException || isInsideNoPreferenceBlock(css, match.index ?? 0)).toBe(true);
    }
    expect(css).toContain('.press { transition:');
    expect(read('src/components/motion/run-motion.ts')).toContain('data-motion-running');
    for (const match of css.matchAll(/scroll-behavior\s*:\s*smooth\s*;/g)) {
      expect(isInsideNoPreferenceBlock(css, match.index ?? 0)).toBe(true);
    }
    const breathing = css.match(/@keyframes\s+giant-breathe\s*\{([^}]*(?:\{[^}]*\}[^}]*)?)\}/);
    expect(breathing).not.toBeNull();
    expect(breathing?.[1]).toMatch(/transform\s*:/);
    expect(breathing?.[1]).not.toMatch(/(?:^|;)\s*(?!transform\b|opacity\b)[a-z-]+\s*:/);
    expect(isInsideNoPreferenceBlock(css, css.indexOf('@keyframes giant-breathe'))).toBe(true);
  });
});
