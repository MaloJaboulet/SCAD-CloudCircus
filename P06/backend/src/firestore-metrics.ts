import { Firestore, Timestamp, type Query } from '@google-cloud/firestore';
import type { MetricsStore } from './core/metrics';
import { searchLookup } from './firestore-lookup';
import type { MetricEvent } from './types';

export function createFirestoreMetricsStore(projectId: string, databaseId?: string): MetricsStore {
	const firestore = new Firestore({ projectId, databaseId, ignoreUndefinedProperties: true });
	const metrics = firestore.collection('metrics');

	return {
		lookup: searchLookup(async (filters, limit) => {
			let query: Query = metrics;
			for (const [field, value] of Object.entries(filters)) query = query.where(field, '==', value);
			const snapshot = await query.limit(limit).get();
			return snapshot.docs.map((doc) => {
				const event = doc.data();
				return { ...event, timestamp: event.timestamp.toDate().toISOString() } as MetricEvent;
			});
		}),
		async write({ timestamp, ...event }) {
			await metrics.add({ ...event, timestamp: Timestamp.fromDate(new Date(timestamp)) });
		},
	};
}
