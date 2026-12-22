import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkSvg } from '../../test-utils/svg-safety';

const artDirectory = join(process.cwd(), 'public', 'art');
const artFiles = readdirSync(artDirectory);
const credits = readFileSync(join(artDirectory, 'CREDITS.md'), 'utf8');
const imageFiles = artFiles.filter(name => /\.(?:svg|webp|png|jpg)$/i.test(name));

describe('public art assets', () => {
  it('contains only supported art and credits files', () => {
    expect(artFiles.filter(name => !/\.(?:svg|webp|png|jpg)$/i.test(name) && name !== 'CREDITS.md')).toEqual([]);
  });
  it('contains the required emblem and giant assets', () => {
    expect(imageFiles).toContain('emblem.svg');
    expect(imageFiles).toContain('giant.svg');
  });
  it('credits each image and names only existing files', () => {
    const names = [...credits.matchAll(/`([^`]+\.(?:svg|webp|png|jpg))`/gi)].map(match => match[1]);
    expect(names.sort()).toEqual([...imageFiles].sort());
    for (const name of names) expect(imageFiles).toContain(name);
  });
  it('checks every SVG against the security and size budget rules', () => {
    for (const name of imageFiles.filter(item => item.endsWith('.svg'))) {
      const budgetBytes = name === 'emblem.svg' ? 60000 : name === 'giant.svg' ? 250000 : 100000;
      expect(checkSvg({ name, content: readFileSync(join(artDirectory, name), 'utf8'), budgetBytes }), name).toEqual([]);
    }
  });
});
