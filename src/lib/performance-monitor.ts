import { useEffect, useRef } from 'react';

export type PerformanceOperation =
  | 'products.search'
  | 'products.categories'
  | 'products.detail'
  | 'products.byIds'
  | 'image.load'
  | 'screen.home.ready'
  | 'screen.shop.ready';

export type PerformanceMetric = {
  operation: PerformanceOperation;
  durationMs: number;
  outcome: 'success' | 'error';
};

const MAX_METRICS = 60;
const SLOW_OPERATION_MS = 500;
const metrics: PerformanceMetric[] = [];

export function recordPerformance(
  operation: PerformanceOperation,
  durationMs: number,
  outcome: PerformanceMetric['outcome'] = 'success',
): void {
  if (!Number.isFinite(durationMs) || durationMs < 0) return;
  const metric = { operation, durationMs: Math.round(durationMs), outcome };
  metrics.push(metric);
  if (metrics.length > MAX_METRICS) metrics.splice(0, metrics.length - MAX_METRICS);

  if (typeof __DEV__ !== 'undefined' && __DEV__ && metric.durationMs >= SLOW_OPERATION_MS) {
    console.warn(`[performance] ${operation} ${metric.outcome} in ${metric.durationMs}ms`);
  }
}

export async function measurePerformance<T>(
  operation: PerformanceOperation,
  action: () => Promise<T>,
): Promise<T> {
  const startedAt = Date.now();
  try {
    const result = await action();
    recordPerformance(operation, Date.now() - startedAt);
    return result;
  } catch (error) {
    recordPerformance(operation, Date.now() - startedAt, 'error');
    throw error;
  }
}

export function getPerformanceMetrics(): PerformanceMetric[] {
  return metrics.map((metric) => ({ ...metric }));
}

export function clearPerformanceMetrics(): void {
  metrics.length = 0;
}

export function useScreenPerformance(
  operation: 'screen.home.ready' | 'screen.shop.ready',
  ready: boolean,
): void {
  const startedAt = useRef<number | null>(null);
  const recorded = useRef(false);

  useEffect(() => {
    if (startedAt.current === null) startedAt.current = Date.now();
    if (!ready || recorded.current) return;
    recorded.current = true;
    recordPerformance(operation, Date.now() - startedAt.current);
  }, [operation, ready]);
}
