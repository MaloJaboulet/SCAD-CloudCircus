import type { MetricEvent } from './types';

export type MetricsSink = (event: MetricEvent) => void;
