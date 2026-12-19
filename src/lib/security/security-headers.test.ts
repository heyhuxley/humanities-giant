import { describe, expect, it } from 'vitest';
import {
  buildEnforcedCsp,
  buildReportOnlyCsp,
  buildSecurityHeaders,
  supabaseOriginsFor,
} from './security-headers';

const supabase = {
  https: 'https://abc.supabase.co',
  wss: 'wss://abc.supabase.co',
};

describe('security headers', () => {
  it('builds the enforced CSP with exactly the required directives in order', () => {
    expect(buildEnforcedCsp()).toBe(
      "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
    );
  });

  it.each([
    ['https://abc.supabase.co', supabase],
    ['https://abc.supabase.co/rest/v1?x=1', supabase],
  ])('extracts only the Supabase host from %s', (url, expected) => {
    expect(supabaseOriginsFor(url)).toEqual(expected);
  });

  it.each([
    undefined,
    '',
    'http://abc.supabase.co',
    'javascript:alert(1)',
    'https://',
    'not a url',
    `https://${['user', 'pass'].join(':')}@abc.supabase.co`,
    'https://user:pass@abc.supabase.co',
  ])('rejects invalid Supabase URL %s', (url) => {
    expect(supabaseOriginsFor(url)).toBeNull();
  });

  it('rejects or sanitizes directive injection in a Supabase URL', () => {
    const origins = supabaseOriginsFor('https://abc.supabase.co; script-src *');
    expect(
      origins === null ||
        Object.values(origins).every((origin) =>
          !origin.includes(';') && !origin.includes(' ') && !origin.includes('script-src'),
        ),
    ).toBe(true);
  });

  it('includes both Supabase origins only when provided', () => {
    const withSupabase = buildReportOnlyCsp({ supabase, isProduction: false });
    const withoutSupabase = buildReportOnlyCsp({ supabase: null, isProduction: false });

    expect(withSupabase).toContain('connect-src \'self\' https://abc.supabase.co wss://abc.supabase.co');
    expect(withoutSupabase).toContain("connect-src 'self'");
    expect(withoutSupabase).not.toContain(supabase.https);
    expect(withoutSupabase).not.toContain(supabase.wss);
  });

  it.each([
    [false, true],
    [true, false],
  ])('includes unsafe-eval only in development when production is %s', (isProduction, included) => {
    expect(buildReportOnlyCsp({ supabase: null, isProduction }).includes("'unsafe-eval'")).toBe(included);
  });

  it.each([
    [false, false],
    [true, true],
  ])('includes upgrade-insecure-requests only in production when production is %s', (isProduction, included) => {
    expect(buildReportOnlyCsp({ supabase: null, isProduction }).includes('upgrade-insecure-requests')).toBe(included);
  });

  it('never emits a lone wildcard in any directive value', () => {
    for (const isProduction of [false, true]) {
      const policies = [
        buildEnforcedCsp(),
        buildReportOnlyCsp({ supabase, isProduction }),
      ];

      for (const policy of policies) {
        for (const directive of policy.split('; ')) {
          expect(directive.split(/\s+/)).not.toContain('*');
        }
      }
    }
  });

  it('does not allow data sources in script-src or connect-src', () => {
    for (const isProduction of [false, true]) {
      const policy = buildReportOnlyCsp({ supabase, isProduction });
      const scriptDirective = policy.split('; ').find((directive) => directive.startsWith('script-src '));
      const connectDirective = policy.split('; ').find((directive) => directive.startsWith('connect-src '));

      expect(scriptDirective).toBeDefined();
      expect(connectDirective).toBeDefined();
      expect(scriptDirective).not.toContain('data:');
      expect(connectDirective).not.toContain('data:');
    }
  });

  it('emits non-empty, newline-free header names and values', () => {
    for (const isProduction of [false, true]) {
      const [rule] = buildSecurityHeaders({ supabaseUrl: 'https://abc.supabase.co', isProduction });

      expect(rule.headers.length).toBeGreaterThan(0);
      for (const { key, value } of rule.headers) {
        for (const field of [key, value]) {
          expect(field.length).toBeGreaterThan(0);
          expect(field).not.toMatch(/[\r\n]/);
        }
      }
    }
  });

  it.each([
    [false, false],
    [true, true],
  ])('adds HSTS only in production when production is %s', (isProduction, included) => {
    const [rule] = buildSecurityHeaders({ supabaseUrl: undefined, isProduction });
    const hsts = rule.headers.find((header) => header.key === 'Strict-Transport-Security');

    expect(hsts !== undefined).toBe(included);
    if (hsts) {
      expect(hsts.value).toBe('max-age=31536000');
      expect(hsts.value).not.toContain('includeSubDomains');
      expect(hsts.value).not.toContain('preload');
    }
  });

  it('uses the catch-all source and returns fresh objects on every call', () => {
    const first = buildSecurityHeaders({ supabaseUrl: undefined, isProduction: false });
    const second = buildSecurityHeaders({ supabaseUrl: undefined, isProduction: false });

    expect(first).toHaveLength(1);
    expect(first[0].source).toBe('/(.*)');
    expect(first).not.toBe(second);
    expect(first[0]).not.toBe(second[0]);
    expect(first[0].headers).not.toBe(second[0].headers);
    expect(first[0].headers[0]).not.toBe(second[0].headers[0]);
  });

  it('keeps frame-ancestors in both CSP headers and connect-src self in report-only CSP', () => {
    const [rule] = buildSecurityHeaders({ supabaseUrl: undefined, isProduction: false });
    const enforced = rule.headers.find((header) => header.key === 'Content-Security-Policy');
    const reportOnly = rule.headers.find((header) => header.key === 'Content-Security-Policy-Report-Only');

    expect(enforced?.value).toContain("frame-ancestors 'none'");
    expect(reportOnly?.value).toContain("frame-ancestors 'none'");
    expect(reportOnly?.value).toContain("connect-src 'self'");
  });
});
