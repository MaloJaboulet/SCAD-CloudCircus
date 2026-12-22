import type { MetricEvent } from '../types';

/** Persists a single measurement. Resolves after the backing store accepts it. */
export interface MetricsStore {
	write(event: MetricEvent): Promise<void>;
}

