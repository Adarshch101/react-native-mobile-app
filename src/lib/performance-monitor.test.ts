import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearPerformanceMetrics,
  getPerformanceMetrics,
  recordPerformance,
} from './performance-monitor';

afterEach(() => {
  clearPerformanceMetrics();
  vi.restoreAllMocks();
});

describe('performance diagnostics', () => {
  it('keeps only a bounded, data-minimal sample of operation timings', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (let index = 0; index < 65; index += 1) {
      recordPerformance('products.search', index + 1);
    }

    const recent = getPerformanceMetrics();
    expect(recent).toHaveLength(60);
    expect(recent[0]).toEqual({
      operation: 'products.search',
      durationMs: 6,
      outcome: 'success',
    });
    expect(warning).not.toHaveBeenCalled();
  });

  it('records failures and warns about slow operations only in development', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    recordPerformance('products.detail', 750, 'error');
    expect(getPerformanceMetrics()).toEqual([{
      operation: 'products.detail',
      durationMs: 750,
      outcome: 'error',
    }]);
    expect(warning).not.toHaveBeenCalled();
  });
});
