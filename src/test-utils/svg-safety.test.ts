import { describe, expect, it } from 'vitest';
import { checkSvg } from './svg-safety';
const clean = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>';
describe('checkSvg', () => {
  it('allows clean SVG, namespace declarations, internal links and leading XML/comment', () => {
    expect(checkSvg({ name: 'clean', content: clean })).toEqual([]);
    expect(checkSvg({ name: 'links', content: '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use href="#shape"/></svg>' })).toEqual([]);
    expect(checkSvg({ name: 'leading', content: '<?xml version="1.0"?><!-- art --><svg/>' })).toEqual([]);
  });
  it.each([
    ['<script/>', 'script element'], ['<foreignObject/>', 'foreignObject element'],
    ['<svg onload="x"/>', 'event handler attribute'], ['<svg><a href="javascript:go"/></svg>', 'javascript URL'],
    ['<svg><image href="data:text/html,x"/></svg>', 'HTML data URL'], ['<iframe/>', 'iframe element'],
    ['<embed/>', 'embed element'], ['<object/>', 'object element'],
    ['<svg><a href="https://example.com"/></svg>', 'non-internal href or src'],
    ['<svg><style>@import "x";</style></svg>', 'external style reference'],
    ['<svg><image src="//example.com/x"/></svg>', 'non-internal href or src'],
    ['not svg', 'content does not start with an <svg> element'],
  ])('detects %s', (content, problem) => { expect(checkSvg({ name: 'fake', content })).toEqual([problem]); });
  it('reports several independent issues once', () => {
    expect(checkSvg({ name: 'bad', content: '<svg onload="x"><script/><a href="https://x"/></svg>' })).toEqual(['script element', 'event handler attribute', 'non-internal href or src', 'external URL']);
  });
  it('reports a byte budget overflow', () => { expect(checkSvg({ name: 'large', content: clean, budgetBytes: 4 })).toContain('file exceeds byte budget'); });
});
