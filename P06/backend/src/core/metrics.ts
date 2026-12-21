import type { MetricEvent } from './types';

export type MetricsSink = (event: MetricEvent) => void;

/** Keep storage independent of metrics availability, but let reads wait for earlier writes. */
export function createMetricsClient(metricsUrl?: string, apiKey?: string) {
	const base = metricsUrl?.replace(/\/+$/, '');
	const headers = { 'X-API-Key': apiKey ?? '' };
	const pending = new Set<Promise<void>>();

	const emit: MetricsSink = (event) => {
		if (!base) return;
		const delivery = fetch(`${base}/events`, {
			method: 'POST',
			headers: { ...headers, 'content-type': 'application/json' },
			body: JSON.stringify(event),
			signal: AbortSignal.timeout(5000),
		})
			.then(async (res) => {
				await res.body?.cancel();
				if (!res.ok) console.warn('Metric event rejected', res.status);
			})
			.catch(() => console.warn('Metric event delivery failed'))
			.finally(() => pending.delete(delivery));
		pending.add(delivery);
	};

	async function aggregate(query: string) {
		await Promise.all(pending);
		// Pass through the original response, including its Content-Length.
		return fetch(`${base}/metrics${query}`, {
			headers: { ...headers, 'accept-encoding': 'identity' },
			signal: AbortSignal.timeout(10000),
		});
	}

	return { emit, aggregate };
}
