import { afterEach, describe, expect, it, vi } from 'vitest';
import { headers } from 'next/headers';
import { getRequestIp } from './request-ip';

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

describe('getRequestIp', () => {
  it('awaits Next headers and selects the valid client address', async () => {
    vi.mocked(headers).mockResolvedValue(new Headers({
      'x-real-ip': '203.0.113.12',
      'x-forwarded-for': '198.51.100.8',
    }));

    await expect(getRequestIp()).resolves.toBe('203.0.113.12');
    expect(headers).toHaveBeenCalledOnce();
  });

  it('falls back to the first forwarded address when the real address is invalid', async () => {
    vi.mocked(headers).mockResolvedValue(new Headers({
      'x-real-ip': 'not-an-ip',
      'x-forwarded-for': '198.51.100.8, 203.0.113.12',
    }));

    await expect(getRequestIp()).resolves.toBe('198.51.100.8');
  });

  it('returns unknown when reading the request headers fails', async () => {
    vi.mocked(headers).mockRejectedValue(new Error('private request error'));

    await expect(getRequestIp()).resolves.toBe('unknown');
  });
});
