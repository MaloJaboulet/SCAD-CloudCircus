import type { MetricsStore } from './core/metrics';
import { searchLookup } from './firestore-lookup';
import type { MetricEvent } from './types';

// Firestore's REST API is usable from Spin, unlike the Node gRPC client.
function firestoreValue(value: unknown): unknown {
	if (value === null) return { nullValue: null };
	if (typeof value === 'string') return { stringValue: value };
	if (typeof value === 'boolean') return { booleanValue: value };
	if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
	if (Array.isArray(value)) return { arrayValue: { values: value.map(firestoreValue) } };
	if (typeof value === 'object') return { mapValue: { fields: firestoreFields(value as Record<string, unknown>) } };
	throw new Error('Unsupported Firestore value');
}

function firestoreFields(value: Record<string, unknown>): Record<string, unknown> {
	return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => [k, firestoreValue(v)]));
}

type Document = { fields: Record<string, Field> };
type Field = { mapValue: Document } | { integerValue: string } | { doubleValue: number }
	| { stringValue: string } | { timestampValue: string } | { booleanValue: boolean };

function decodeDocument({ fields }: Document): Record<string, unknown> {
	return Object.fromEntries(Object.entries(fields).map(([key, field]) => {
		if ('mapValue' in field) return [key, decodeDocument(field.mapValue)];
		if ('integerValue' in field) return [key, Number(field.integerValue)];
		return [key, Object.values(field)[0]];
	}));
}

export function createFirestoreRestMetricsStore(projectId: string, databaseId: string, accessToken: string): MetricsStore {
	const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;
	async function post(path: string, body: unknown) {
		let token = accessToken;
		if (!token) {
			const response = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
				headers: { 'Metadata-Flavor': 'Google' },
			});
			if (!response.ok) throw new Error(`Metadata token request failed: ${response.status}`);
			const credentials = await response.json() as { access_token: string };
			token = credentials.access_token;
		}
		const response = await fetch(url + path, {
			method: 'POST',
			headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
		});
		if (!response.ok) throw new Error(`Firestore request failed: ${response.status} ${await response.text()}`);
		return response;
	}

	return {
		lookup: searchLookup(async (conditions, limit) => {
			const filters = Object.entries(conditions).map(([fieldPath, value]) => ({
				fieldFilter: { field: { fieldPath }, op: 'EQUAL', value: firestoreValue(value) },
			}));
			const response = await post(':runQuery', {
				structuredQuery: {
					from: [{ collectionId: 'metrics' }],
					where: { compositeFilter: { op: 'AND', filters } },
					limit,
				},
			});
			const rows = await response.json() as { document?: Document }[];
			return rows.flatMap(({ document }) => document ? [decodeDocument(document) as unknown as MetricEvent] : []);
		}),
		async write({ timestamp, ...event }) {
			await post('/metrics', { fields: { ...firestoreFields(event), timestamp: { timestampValue: timestamp } } });
		},
	};
}
