import { Firestore, Timestamp } from '@google-cloud/firestore';
import type { MetricsStore } from './core/metrics';

export function createFirestoreMetricsStore(projectId: string, databaseId?: string): MetricsStore {
	const firestore = new Firestore({ projectId, databaseId, ignoreUndefinedProperties: true });
	const metrics = firestore.collection('metrics');

	return {
		async write({ timestamp, ...event }) {
			await metrics.add({ ...event, timestamp: Timestamp.fromDate(new Date(timestamp)) });
		},
	};
}
