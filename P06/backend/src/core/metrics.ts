import type { CompressionConfig, Flavour, MetricEvent } from '../types';

export interface MetricsStore {
	write(event: MetricEvent): Promise<void>;
	/** Matching search measurements, preferring the requested raw size. */
	lookup?(configuration: CompressionConfig, flavour: Flavour, rawBytes: number): Promise<MetricEvent[]>;
}

