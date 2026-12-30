import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAsyncCache } from './async-cache';

afterEach(() => {
  vi.useRealTimers();
});

describe('bounded async cache', () => {
  it('deduplicates concurrent requests and reuses the cached value', async () => {
    const cache = createAsyncCache<string>(1_000, 2);
    let resolveRequest: (value: string) => void = () => {};
    const load = vi.fn(() => new Promise<string>((resolve) => {
      resolveRequest = resolve;
    }));

    const first = cache.get('catalogue', load);
    const second = cache.get('catalogue', load);
    expect(load).toHaveBeenCalledTimes(1);
    resolveRequest('products');
    await expect(first).resolves.toBe('products');
    await expect(second).resolves.toBe('products');
    await expect(cache.get('catalogue', load)).resolves.toBe('products');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('expires values, bounds entries, and does not recache requests invalidated in flight', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const cache = createAsyncCache<string>(100, 1);
    await cache.get('first', async () => 'old');
    await cache.get('second', async () => 'new');
    const firstLoader = vi.fn(async () => 'reloaded');
    await cache.get('first', firstLoader);
    expect(firstLoader).toHaveBeenCalledTimes(1);

    let resolveOldRequest: (value: string) => void = () => {};
    const oldRequest = cache.get('stale', () => new Promise<string>((resolve) => {
      resolveOldRequest = resolve;
    }));
    cache.clear();
    await expect(cache.get('stale', async () => 'fresh')).resolves.toBe('fresh');
    resolveOldRequest('obsolete');
    await expect(oldRequest).resolves.toBe('obsolete');
    const afterClearLoader = vi.fn(async () => 'unexpected');
    await expect(cache.get('stale', afterClearLoader)).resolves.toBe('fresh');
    expect(afterClearLoader).not.toHaveBeenCalled();

    vi.advanceTimersByTime(101);
    const expiredLoader = vi.fn(async () => 'after-expiration');
    await expect(cache.get('stale', expiredLoader)).resolves.toBe('after-expiration');
    expect(expiredLoader).toHaveBeenCalledTimes(1);
  });
});
