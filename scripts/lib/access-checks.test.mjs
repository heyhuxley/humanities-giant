import { describe, expect, it } from 'vitest';
import {
  CODE_ALPHABET,
  buildBaseState,
  classifyAllowed,
  classifyDenied,
  classifyErrorCode,
  classifyNoError,
  classifyRpcDenied,
  deniedWithControl,
  formatReport,
  generateCode,
  leakDetail,
  lockOutcome,
  makeRow,
  parseBurst,
  projectRefFromUrl,
  rpcDeniedWithControl,
  scrub,
  summarize,
} from './access-checks.mjs';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnopqrstuvwxyz123456';

describe('classifyDenied', () => {
  it.each([
    ['an error', { data: null, error: { code: '42501' } }, 'DENIED'],
    ['null data', { data: null, error: null }, 'DENIED'],
    ['empty array', { data: [], error: null }, 'DENIED'],
    ['count zero', { data: [{ a: 1 }], error: null, count: 0 }, 'DENIED'],
    ['rows', { data: [{ a: 1 }], error: null }, 'LEAKED'],
    ['one object', { data: { a: 1 }, error: null }, 'LEAKED'],
    ['undefined result', undefined, 'UNCLEAR'],
    ['non-object result', 'x', 'UNCLEAR'],
  ])('%s', (_n, result, expected) => {
    expect(classifyDenied(result)).toBe(expected);
  });
});

describe('classifyRpcDenied', () => {
  it.each([
    ['ran without error', { data: null, error: null }, 'LEAKED'],
    ['permission denied', { error: { code: '42501' } }, 'DENIED'],
    ['raised exception', { error: { code: 'P0001' } }, 'DENIED'],
    ['function not found', { error: { code: 'PGRST202' } }, 'UNCLEAR'],
    ['undefined function', { error: { code: '42883' } }, 'UNCLEAR'],
    ['bad uuid text', { error: { code: '22P02' } }, 'UNCLEAR'],
    ['no result', null, 'UNCLEAR'],
  ])('%s', (_n, result, expected) => {
    expect(classifyRpcDenied(result)).toBe(expected);
  });
});

describe('classifyAllowed, classifyNoError, classifyErrorCode', () => {
  it('allowed needs enough rows and no error', () => {
    expect(classifyAllowed({ data: [1, 2, 3], error: null }, 3)).toBe('ALLOWED');
    expect(classifyAllowed({ data: [1, 2], error: null }, 3)).toBe('BROKEN');
    expect(classifyAllowed({ data: { a: 1 }, error: null })).toBe('ALLOWED');
    expect(classifyAllowed({ data: null, error: null })).toBe('BROKEN');
    expect(classifyAllowed({ data: [1], error: { code: 'x' } })).toBe('BROKEN');
    expect(classifyAllowed(undefined)).toBe('BROKEN');
  });
  it('no-error classification', () => {
    expect(classifyNoError({ data: null, error: null })).toBe('OK');
    expect(classifyNoError({ error: { code: 'x' } })).toBe('ERROR');
    expect(classifyNoError(null)).toBe('ERROR');
  });
  it('error code matching reports the actual code', () => {
    expect(classifyErrorCode({ error: { code: '23514' } }, ['23514'])).toEqual({ outcome: 'MATCHED', code: '23514' });
    expect(classifyErrorCode({ error: { code: '42501' } }, ['23514'])).toEqual({ outcome: 'MISMATCH', code: '42501' });
    expect(classifyErrorCode({ error: null }, ['23514'])).toEqual({ outcome: 'MISMATCH', code: null });
  });
});

describe('controls and details', () => {
  it('denied with control', () => {
    expect(deniedWithControl({ data: [], error: null }, true).status).toBe('PASS');
    expect(deniedWithControl({ data: [], error: null }, false).status).toBe('INCONCLUSIVE');
    expect(deniedWithControl({ data: [{ id: 1 }], error: null }, true).status).toBe('FAIL');
    expect(deniedWithControl({ data: [{ id: 1 }], error: null }, false).status).toBe('FAIL');
    expect(deniedWithControl(undefined, true).status).toBe('INCONCLUSIVE');
  });
  it('rpc denied with control', () => {
    expect(rpcDeniedWithControl({ error: { code: '42501' } }).status).toBe('PASS');
    expect(rpcDeniedWithControl({ error: { code: '42501' } }, false).status).toBe('INCONCLUSIVE');
    expect(rpcDeniedWithControl({ error: null }).status).toBe('FAIL');
    expect(rpcDeniedWithControl({ error: { code: 'PGRST202' } }).status).toBe('INCONCLUSIVE');
  });
  it('leak detail never includes row contents', () => {
    const d = leakDetail({ data: [{ secret: 'topsecret' }, { secret: 'x' }] });
    expect(d).toBe('2 row(s) came back');
    expect(leakDetail({ data: { secret: 'topsecret' } })).not.toContain('topsecret');
  });
});

describe('lockOutcome', () => {
  it('passes on the expected trigger code', () => {
    expect(lockOutcome({ error: { code: 'PJ006' } }).status).toBe('PASS');
  });
  it('accepts extra codes when asked', () => {
    expect(lockOutcome({ error: { code: '23503' } }, { acceptCodes: ['PJ006', '23503'] }).status).toBe('PASS');
  });
  it('flags other codes as inconclusive', () => {
    expect(lockOutcome({ error: { code: '42501' } }).status).toBe('INCONCLUSIVE');
  });
  it('fails when the change was applied', () => {
    expect(lockOutcome({ data: [{ id: 1 }], error: null }, { unchanged: true }).status).toBe('FAIL');
    expect(lockOutcome({ data: null, error: null }, { rpc: true }).status).toBe('FAIL');
  });
  it('zero rows count as a pass only when the row is unchanged', () => {
    expect(lockOutcome({ data: [], error: null }, { unchanged: true }).status).toBe('PASS');
    expect(lockOutcome({ data: [], error: null }, { unchanged: false }).status).toBe('FAIL');
  });
  it('handles a missing result', () => {
    expect(lockOutcome(null).status).toBe('INCONCLUSIVE');
  });
});

describe('rows, summary and report', () => {
  it('makeRow validates', () => {
    expect(makeRow('A1', 'g', 't', 'PASS', 'd')).toEqual({ id: 'A1', group: 'g', title: 't', status: 'PASS', detail: 'd' });
    expect(() => makeRow('A1', 'g', 't', 'OK', 'd')).toThrow();
    expect(() => makeRow('', 'g', 't', 'PASS', 'd')).toThrow();
  });
  it('summarize and exit codes', () => {
    const r = (s) => makeRow('x', 'g', 't', s, '');
    expect(summarize([r('PASS'), r('PASS')])).toEqual({ pass: 2, fail: 0, inconclusive: 0, exitCode: 0 });
    expect(summarize([r('PASS'), r('FAIL')]).exitCode).toBe(1);
    expect(summarize([r('PASS'), r('INCONCLUSIVE')]).exitCode).toBe(3);
    expect(summarize([r('FAIL'), r('INCONCLUSIVE')]).exitCode).toBe(1);
    expect(summarize([]).exitCode).toBe(0);
  });
  it('report redacts tokens, truncates and flattens newlines', () => {
    const rows = [makeRow('A1', 'group', 'title', 'FAIL', `${JWT} ${'x'.repeat(300)}\nsecond line`)];
    const out = formatReport(rows);
    expect(out).not.toContain(JWT);
    expect(out).toContain('[redacted]');
    expect(out.split('\n').every((l) => l.length < 200)).toBe(true);
    expect(out).toContain('0 passed, 1 failed, 0 inconclusive');
  });
  it('scrub handles tokens, new key formats and non-strings', () => {
    expect(scrub(`a ${JWT} b`)).toBe('a [redacted] b');
    expect(scrub('key sb_secret_abc123XYZ_-')).toBe('key [redacted]');
    expect(scrub('key sb_publishable_abc123')).toBe('key [redacted]');
    expect(scrub('plain text.with.dots')).toBe('plain text.with.dots');
    expect(scrub(undefined)).toBe('');
    expect(scrub(42)).toBe('42');
  });
});

describe('setup helpers', () => {
  it('projectRefFromUrl', () => {
    expect(projectRefFromUrl('https://abcdefghijkl.supabase.co')).toBe('abcdefghijkl');
    expect(projectRefFromUrl('https://ABCdef.supabase.co/rest/v1')).toBe('abcdef');
    expect(projectRefFromUrl('not a url')).toBeNull();
    expect(projectRefFromUrl(undefined)).toBeNull();
  });
  it('parseBurst', () => {
    expect(parseBurst([])).toEqual({ ok: true, value: null });
    expect(parseBurst(['--anon-burst=40'])).toEqual({ ok: true, value: 40 });
    expect(parseBurst(['--anon-burst=1'])).toEqual({ ok: true, value: 1 });
    expect(parseBurst(['--anon-burst=100'])).toEqual({ ok: true, value: 100 });
    for (const bad of ['--anon-burst=0', '--anon-burst=101', '--anon-burst=x', '--anon-burst=', '--anon-burst=1.5', '--anon-burst=-3']) {
      expect(parseBurst([bad]).ok).toBe(false);
    }
    expect(parseBurst(undefined)).toEqual({ ok: true, value: null });
  });
  it('generateCode uses the alphabet and a six character length', () => {
    expect(CODE_ALPHABET).toHaveLength(31);
    expect(generateCode(() => 0)).toBe('AAAAAA');
    expect(generateCode(() => 30)).toBe('999999');
    expect(() => generateCode(() => 31)).toThrow();
    expect(() => generateCode(() => 1.5)).toThrow();
    const calls = [];
    generateCode((max) => { calls.push(max); return 0; });
    expect(calls).toEqual([31, 31, 31, 31, 31, 31]);
  });
  it('base state has a safe shape', () => {
    const s = buildBaseState();
    expect(s.status).toBe('waiting');
    expect(s.correctIndex).toBeNull();
    expect(s.lifelines.phone.hintIsCorrect).toBeNull();
    expect(buildBaseState()).not.toBe(s);
  });
});
