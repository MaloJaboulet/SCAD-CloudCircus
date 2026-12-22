import assert from 'node:assert/strict';
import test from 'node:test';

const base = process.env.METRICS_URL || 'http://127.0.0.1:8081';
const key = process.env.API_KEY;
const token = process.env.FIRESTORE_ACCESS_TOKEN;
const createdDocuments = [];
const project = process.env.FIRESTORE_PROJECT_ID || 'scad-p06';
const database = process.env.FIRESTORE_DATABASE_ID || 'scad-p06-db';
assert.ok(key && token && process.env.FIRESTORE_PROJECT_ID && process.env.FIRESTORE_DATABASE_ID,
	'Set API_KEY, FIRESTORE_ACCESS_TOKEN, FIRESTORE_PROJECT_ID and FIRESTORE_DATABASE_ID for a dedicated empty test database');
const collection = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(project)}/databases/${encodeURIComponent(database)}/documents/metrics`;

test.after(async () => {
	await Promise.all(createdDocuments.map(async (name) => {
		const res = await fetch(`https://firestore.googleapis.com/v1/${name}`, {
			method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
		});
		assert.ok(res.ok || res.status === 404, `Failed to remove test document ${name}: ${await res.text()}`);
	}));
});

async function request(path, { method = 'GET', status = 200, apiKey = key } = {}) {
	const res = await fetch(base + path, {
		method,
		headers: apiKey ? { 'X-API-Key': apiKey } : {},
	});
	const text = await res.text();
	assert.equal(res.status, status, path + ' ' + text);
	const type = res.headers.get('content-type').split(';')[0];
	assert.equal(type, status >= 400 ? 'application/problem+json' : 'application/json');
	const data = JSON.parse(text);
	if (status >= 400) {
		assert.equal(data.status, status);
		assert.ok(data.title);
	}
	return data;
}

function documentFields(values) {
	return Object.fromEntries(Object.entries(values).map(([name, value]) => {
		if (typeof value === 'string') return [name, { stringValue: value }];
		if (typeof value === 'boolean') return [name, { booleanValue: value }];
		if (Number.isInteger(value)) return [name, { integerValue: String(value) }];
		if (typeof value === 'number') return [name, { doubleValue: value }];
		return [name, { mapValue: { fields: documentFields(value) } }];
	}));
}

async function seedEvent({ timestamp, ...event }) {
	const res = await fetch(collection, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
		body: JSON.stringify({ fields: { timestamp: { timestampValue: timestamp }, ...documentFields(event) } }),
	});
	const body = await res.text();
	assert.equal(res.status, 200, body);
	createdDocuments.push(JSON.parse(body).name);
}

const sample = {
	timestamp: '2025-01-01T00:00:00.125Z',
	operation: 'search',
	flavour: 'container',
	configuration: { mode: 'conventional', conventional: { algorithm: 'gzip', level: 6 } },
	rawBytes: 3_000_000_000,
	storedBytes: 600,
	execution: { durationMs: 2.5, decompressionRequired: true, peakTemporaryMemoryBytes: 50 },
};

test('header authentication and query validation', async () => {
	await request('/metrics', { apiKey: null, status: 401 });
	await request('/metrics?' + new URLSearchParams({ apiKey: key }), { apiKey: null, status: 401 });
	await request('/metrics?groupBy=bad', { apiKey: 'wrong', status: 401 });
	for (const query of [
		'operation=write',
		'mode=',
		'mode=none&mode=searchable',
		'groupBy=flavour',
		'from=2025-02-29T00:00:00Z',
		'from=2025-01-01T00:00:00Ztrailing',
		'from=2025-01-01T00:00:00.1.2Z',
		'to=2025-01-01',
		'from=2025-01-01T00:00:01Z&to=2025-01-01T00:00:00Z',
	]) {
		await request('/metrics?' + query, { status: 400 });
	}
});

test('only GET /metrics is exposed', async () => {
	await request('/health', { status: 404 });
	await request('/status', { status: 404 });
	await request('/aggregateMetrics', { status: 404 });
	await request('/events', { method: 'POST', status: 404 });
	await request('/metrics', { method: 'POST', status: 404 });
});

test('an empty collection returns no groups', async () => {
	assert.deepEqual(await request('/metrics'), { groups: [] });
});

test('filtering, time zone offsets, inclusive start and exclusive end', async () => {
	await seedEvent(sample);
	const from = '2025-01-01T01:00:00.125+01:00';
	const to = '2025-01-01T00:00:00.126Z';
	const query = new URLSearchParams({ from, to, operation: 'search', mode: 'conventional' });
	assert.deepEqual(await request('/metrics?' + query), {
		from,
		to,
		groups: [
			{
				key: {},
				count: 1,
				durationMs: { avg: 2.5, p50: 2.5, p95: 2.5, max: 2.5 },
				rawBytesProcessed: sample.rawBytes,
				storedBytes: 600,
				decompressionCount: 1,
				peakTemporaryMemoryBytes: 50,
			},
		],
	});
	assert.deepEqual((await request('/metrics?to=' + sample.timestamp)).groups, []);
	assert.deepEqual((await request('/metrics?from=2025-01-01T00:00:00.125000001Z')).groups, []);
	assert.equal((await request('/metrics?from=2025-01-01t00:00:00.1z&to=2025-01-01T00:00:00.125000001Z')).groups[0].count, 1);
	assert.deepEqual((await request('/metrics?from=' + to)).groups, []);
	assert.deepEqual((await request('/metrics?operation=count')).groups, []);
});

test('nearest ranks, sums and peaks across unsorted samples and multiple groups', async () => {
	const events = Array.from({ length: 20 }, (_, i) => ({
		...sample,
		execution: { durationMs: (i * 7) % 20, decompressionRequired: i % 2 === 0, peakTemporaryMemoryBytes: i * 10 },
	}));
	for (const [operation, configuration] of [
		['ingest', { mode: 'none' }],
		['count', { mode: 'searchable', searchable: { technique: 'fm-index' } }],
		['reconfigure', { mode: 'computable', searchable: { technique: 'other' } }],
	]) {
		events.push({ ...sample, operation, configuration, flavour: 'wasm', execution: { durationMs: 1, decompressionRequired: false } });
	}
	await Promise.all(events.map(seedEvent));
	const { groups } = await request('/metrics?groupBy=operation&mode=conventional');
	assert.deepEqual(groups, [
		{
			key: { operation: 'search' },
			count: 21,
			durationMs: { avg: 192.5 / 21, p50: 9, p95: 18, max: 19 },
			rawBytesProcessed: 21 * sample.rawBytes,
			storedBytes: 21 * 600,
			decompressionCount: 11,
			peakTemporaryMemoryBytes: 190,
		},
	]);
	for (const [dimension, expected] of Object.entries({
		mode: { conventional: 21, none: 1, searchable: 1, computable: 1 },
		operation: { search: 21, ingest: 1, count: 1, reconfigure: 1 },
		algorithm: { gzip: 21, none: 1, 'fm-index': 1, other: 1 },
	})) {
		const result = await request('/metrics?groupBy=' + dimension);
		assert.deepEqual(Object.fromEntries(result.groups.map((g) => [g.key[dimension], g.count])), expected);
	}
	assert.deepEqual(await request('/metrics?groupBy=none'), await request('/metrics'));
});

test('fetches external Firestore writes and groups in timestamp order', async () => {
	for (const [operation, timestamp, duration] of [
		['count', '2025-02-01T01:00:00.124+01:00', 4],
		['search', '2025-02-01T00:00:00.123Z', 7],
	]) {
		await seedEvent({
			...sample,
			timestamp,
			operation,
			configuration: { mode: 'none' },
			execution: { durationMs: duration, decompressionRequired: false },
		});
	}
	const { groups } = await request('/metrics?groupBy=operation&from=2025-02-01T00:00:00.123Z');
	assert.deepEqual(groups.map((group) => [group.key.operation, group.durationMs.avg]), [
		['search', 7],
		['count', 4],
	]);
});
