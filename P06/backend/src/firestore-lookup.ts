import type { MetricsStore } from './core/metrics';
import type { MetricEvent } from './types';

type Filters = Record<string, string | number>;
type Query = (filters: Filters, limit: number) => Promise<MetricEvent[]>;

/** Both Firestore clients use the same equality filters and bounded reads. */
export function searchLookup(query: Query): NonNullable<MetricsStore['lookup']> {
	return async (configuration, flavour, rawBytes) => {
		const filters: Filters = { operation: 'search', flavour, 'configuration.mode': configuration.mode };
		if (configuration.conventional) {
			filters['configuration.conventional.algorithm'] = configuration.conventional.algorithm;
			filters['configuration.conventional.level'] = configuration.conventional.level;
		}
		if (configuration.searchable) filters['configuration.searchable.technique'] = configuration.searchable.technique;

		let timeout: ReturnType<typeof setTimeout> | undefined;
		const deadline = new Promise<never>((_, reject) => {
			timeout = setTimeout(() => reject(new Error('Firestore metric lookup timed out')), 2_000);
		});
		try {
			const exact = await Promise.race([query({ ...filters, rawBytes }, 32), deadline]);
			if (exact.length) return exact;
			return await Promise.race([query(filters, 32), deadline]);
		} finally {
			clearTimeout(timeout);
		}
	};
}
