import type { MetricsStore } from './core/metrics';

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

export function createFirestoreRestMetricsStore(projectId: string, databaseId: string, accessToken: string): MetricsStore {
	const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/metrics`;
	return {
		async write({ timestamp, ...event }) {
			let token = accessToken;
			if (!token) {
				const response = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
					headers: { 'Metadata-Flavor': 'Google' },
				});
				if (!response.ok) throw new Error(`Metadata token request failed: ${response.status}`);
				const credentials = await response.json() as { access_token: string };
				token = credentials.access_token;
			}
			const response = await fetch(url, {
				method: 'POST',
				headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
				body: JSON.stringify({ fields: { ...firestoreFields(event), timestamp: { timestampValue: timestamp } } }),
			});
			if (!response.ok) throw new Error(`Firestore write failed: ${response.status} ${await response.text()}`);
		},
	};
}
