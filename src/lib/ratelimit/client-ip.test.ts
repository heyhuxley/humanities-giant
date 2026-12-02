import { describe, expect, it } from 'vitest';
import { isValidIp, pickClientIp } from './client-ip';

function headers(values: Record<string, unknown>) {
  return {
    get(name: string): string | null | undefined {
      return values[name] as string | null | undefined;
    },
  };
}

describe('client IP parsing', () => {
  it('validates IPv4 and IPv6 addresses', () => {
    for (const value of ['0.0.0.0', '192.168.1.1', '255.255.255.255']) {
      expect(isValidIp(value)).toBe(true);
    }
    for (const value of ['::1', '2001:db8::1', 'fe80::1']) {
      expect(isValidIp(value)).toBe(true);
    }
  });

  it('reads either supported header and prefers x-real-ip', () => {
    expect(pickClientIp(headers({ 'x-real-ip': '192.0.2.1' }))).toBe('192.0.2.1');
    expect(pickClientIp(headers({ 'x-forwarded-for': '2001:db8::1' }))).toBe('2001:db8::1');
    expect(pickClientIp(headers({
      'x-real-ip': '192.0.2.1',
      'x-forwarded-for': '198.51.100.2',
    }))).toBe('192.0.2.1');
  });

  it('uses only the first forwarded address', () => {
    expect(pickClientIp(headers({ 'x-forwarded-for': '1.2.3.4, evil' })))
      .toBe('1.2.3.4');
    expect(pickClientIp(headers({ 'x-forwarded-for': '198.51.100.1, 203.0.113.2' })))
      .toBe('198.51.100.1');
    expect(pickClientIp(headers({ 'x-forwarded-for': 'invalid, 203.0.113.2' })))
      .toBe('unknown');
  });

  it('rejects malformed or spoofed values and returns unknown when headers are absent', () => {
    const invalidValues = [
      '1.2.3.4, evil',
      '999.1.1.1',
      '1.2.3',
      'abc',
      '1.2.3.4:80',
      'fe80::1%eth0',
      'javascript:alert(1)',
      'x'.repeat(1000),
    ];

    for (const value of invalidValues) {
      expect(isValidIp(value), value).toBe(false);
      expect(pickClientIp(headers({ 'x-real-ip': value })), value)
        .toBe('unknown');
    }

    expect(isValidIp(' 1.2.3.4 ')).toBe(false);
    expect(pickClientIp(headers({ 'x-real-ip': ' 1.2.3.4 ' }))).toBe('1.2.3.4');
    expect(pickClientIp(headers({ 'x-real-ip': '::1' }))).toBe('::1');
    expect(pickClientIp(headers({ 'x-real-ip': '2001:db8::1' }))).toBe('2001:db8::1');
    expect(pickClientIp(headers({
      'x-real-ip': '999.1.1.1',
      'x-forwarded-for': '999.1.1.1',
    }))).toBe('unknown');
    expect(pickClientIp(headers({}))).toBe('unknown');
    expect(pickClientIp(headers({ 'x-real-ip': null, 'x-forwarded-for': undefined })))
      .toBe('unknown');
  });

  it('treats array and other non-string header values as absent without throwing', () => {
    expect(pickClientIp(headers({ 'x-real-ip': ['192.0.2.1'] }))).toBe('unknown');
    expect(pickClientIp(headers({ 'x-real-ip': 42, 'x-forwarded-for': false })))
      .toBe('unknown');
    expect(pickClientIp({ get: () => { throw new Error('header read failed'); } }))
      .toBe('unknown');
  });
});
