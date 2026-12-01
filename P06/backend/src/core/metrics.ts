import type { MetricEvent } from './types';

export type MetricsSink = (event: MetricEvent) => void;

/** Sends events to the metrics service. No URL = events are dropped (local dev). */
export function createMetricsSink(metricsUrl?: string): MetricsSink {
	if (!metricsUrl) return () => {};
	return (event) => {
		// TODO: agree on path + payload with the metrics service; in Spin, unawaited fetches may be cut off
		fetch(`${metricsUrl}/events`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(event),
		}).catch(() => {});
	};
}
