import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkArtAsset } from '../../test-utils/art-assets';

describe('art assets', () => {
  it('checks real SVG assets and their size budgets', () => {
    const directory = join(process.cwd(), 'public/art');
    const entries = readdirSync(directory, { withFileTypes: true });
    const credits = readFileSync(join(directory, 'CREDITS.md'), 'utf8');

    for (const entry of entries) {
      expect(entry.isFile()).toBe(true);
      if (entry.name === 'CREDITS.md') continue;
      expect(/\.(?:svg|webp|png|jpe?g)$/i.test(entry.name)).toBe(true);
      if (!/\.svg$/i.test(entry.name)) continue;
      const content = readFileSync(join(directory, entry.name), 'utf8');
      expect(checkArtAsset({ name: entry.name, content }), entry.name).toEqual([]);
      const size = statSync(join(directory, entry.name)).size;
      if (/emblem\.svg$/i.test(entry.name)) expect(size).toBeLessThanOrEqual(60000);
      else if (/giant\.svg$/i.test(entry.name)) expect(size).toBeLessThanOrEqual(250000);
      else expect(size).toBeLessThanOrEqual(100000);
    }

    for (const entry of entries) {
      if (entry.name === 'CREDITS.md' || !/\.(?:svg|webp|png|jpe?g)$/i.test(entry.name)) continue;
      expect(credits).toContain(entry.name);
    }
  });

  it('rejects each forbidden SVG pattern from fake input', () => {
    const clean = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>';
    expect(checkArtAsset({ name: 'clean.svg', content: clean })).toEqual([]);

    const cases = [
      '<svg><script>alert(1)</script></svg>',
      '<svg><foreignObject><div /></foreignObject></svg>',
      '<svg onload="alert(1)"></svg>',
      '<svg><a href="javascript:alert(1)">x</a></svg>',
      '<svg><image href="data:text/html,x"/></svg>',
      '<svg><iframe /></svg>',
      '<svg><embed /></svg>',
      '<svg><object /></svg>',
      '<svg><image href="https://example.com/a.svg"/></svg>',
      '<svg><style>@import "https://example.com/a.css";</style></svg>',
      '<div><svg /></div>',
    ];
    for (const content of cases) {
      expect(checkArtAsset({ name: 'fake.svg', content }).length, content).toBeGreaterThan(0);
    }
  });
});
