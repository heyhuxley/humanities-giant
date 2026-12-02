import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  redisConstructor: vi.fn(),
  ratelimitConstructor: vi.fn(),
  slidingWindow: vi.fn((limit: number, window: string) => ({ limit, window })),
  limit: vi.fn(),
  remaining: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@upstash/redis', () => ({
  Redis: class MockRedis {
    constructor(options: unknown) {
      mocks.redisConstructor(options);
    }
  },
}));
vi.mock('@upstash/ratelimit', () => ({
  Ratelimit: class MockRatelimit {
    static slidingWindow(limit: number, window: string) {
      return mocks.slidingWindow(limit, window);
    }

    constructor(options: unknown) {
      mocks.ratelimitConstructor(options);
    }

    limit(identifier: string) {
      return mocks.limit(identifier);
    }

    getRemaining(identifier: string) {
      return mocks.remaining(identifier);
    }
  },
}));

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  mocks.redisConstructor.mockClear();
  mocks.ratelimitConstructor.mockClear();
  mocks.slidingWindow.mockClear();
  mocks.limit.mockReset().mockResolvedValue({ success: true, reset: 1234 });
  mocks.remaining.mockReset().mockResolvedValue({ remaining: 4, reset: 5678 });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('getLimiter', () => {
  const urlEnvName = ['UPSTASH', 'REDIS', 'REST', 'URL'].join('_');
  const tokenEnvName = ['UPSTASH', 'REDIS', 'REST', 'TOKEN'].join('_');

  it.each([
    ['', 'token-value'],
    ['https://redis.example.invalid', ''],
  ])('disables limiting when either credential is empty', async (url, token) => {
    vi.stubEnv(urlEnvName, url);
    vi.stubEnv(tokenEnvName, token);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { getLimiter } = await import('./limiter');
    const limiter = getLimiter();

    expect(getLimiter()).toBe(limiter);
    await expect(limiter.consume('join_flood', ['client-ip'])).resolves.toBeNull();
    expect(log.mock.calls).toEqual([['ratelimit_disabled']]);
    expect(mocks.redisConstructor).not.toHaveBeenCalled();
    expect(mocks.ratelimitConstructor).not.toHaveBeenCalled();
  });

  it('reads credentials on first use and lazily caches configured limiters per rule', async () => {
    const { getLimiter } = await import('./limiter');
    vi.stubEnv(urlEnvName, 'https://redis.example.invalid');
    vi.stubEnv(tokenEnvName, 'private-token');
    const limiter = getLimiter();

    await limiter.consume('join_flood', ['client-ip']);
    await limiter.peek('join_flood', ['client-ip']);
    await limiter.consume('host_signin', ['client-ip', 'email-hash']);

    expect(mocks.redisConstructor).toHaveBeenCalledTimes(1);
    expect(mocks.redisConstructor).toHaveBeenCalledWith({
      url: 'https://redis.example.invalid',
      token: 'private-token',
    });
    expect(mocks.ratelimitConstructor).toHaveBeenCalledTimes(2);
    expect(mocks.ratelimitConstructor).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        limiter: { limit: 300, window: '600 s' },
        prefix: 'hg:rl:join_flood',
        analytics: false,
        timeout: 0,
        ephemeralCache: false,
      }),
    );
    expect(mocks.ratelimitConstructor).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        limiter: { limit: 10, window: '900 s' },
        prefix: 'hg:rl:host_signin',
        analytics: false,
        timeout: 0,
        ephemeralCache: false,
      }),
    );
    expect(mocks.slidingWindow).toHaveBeenNthCalledWith(1, 300, '600 s');
    expect(mocks.slidingWindow).toHaveBeenNthCalledWith(2, 10, '900 s');
    expect(mocks.limit).toHaveBeenCalledTimes(2);
    expect(mocks.remaining).toHaveBeenCalledTimes(1);
  });
});
