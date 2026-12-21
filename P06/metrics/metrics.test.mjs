import assert from 'node:assert/strict';
import test from 'node:test';

const base = process.env.METRICS_URL || 'http://127.0.0.1:8081';
const backend = process.env.BACKEND_URL;
const key = process.env.API_KEY;
assert.ok(key, 'Set API_KEY and start a fresh Jolie test instance first');

async function request(path, { body, status = 200, apiKey = key, host = base } = {}) {
	const res = await fetch(host + path, {
		method: body ? 'POST' : 'GET',
		headers: {
			...(apiKey && { 'X-API-Key': apiKey }),
			...(body && { 'Content-Type': 'application/json' }),
		},
		body: JSON.stringify(body),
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

const sample = {
	timestamp: '2025-01-01T00:00:00.125Z',
	operation: 'search',
	flavour: 'container',
	configuration: { mode: 'conventional', conventional: { algorithm: 'gzip', level: 6 } },
	rawBytes: 3_000_000_000,
	storedBytes: 600,
	execution: { durationMs: 2.5, decompressionRequired: true, peakTemporaryMemoryBytes: 50 },
};

test('public health, header authentication and query validation', async () => {
	assert.equal((await request('/health', { apiKey: null })).status, 'UP');
	await request('/metrics', { apiKey: null, status: 401 });
	await request('/metrics?groupBy=bad', { apiKey: 'wrong', status: 401 });
	await request('/events', { apiKey: null, body: sample, status: 401 });
	for (const query of [
		'operation=write',
		'mode=',
		'mode=none&mode=searchable',
		'groupBy=flavour',
		'from=2025-02-29T00:00:00Z',
		'to=2025-01-01',
		'from=2025-01-01T00:00:01Z&to=2025-01-01T00:00:00Z',
	]) {
		await request('/metrics?' + query, { status: 400 });
	}
});

test('invalid events leave the log empty', async () => {
	for (const body of [{}, { ...sample, rawBytes: -1 }, { ...sample, configuration: { mode: 'conventional' } }]) {
		await request('/events', { body, status: 400 });
	}
	assert.deepEqual(await request('/metrics'), { groups: [] });
});

test('filtering, time zone offsets, inclusive start and exclusive end', async () => {
	await request('/events', { body: sample, status: 201 });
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
	await Promise.all(events.map((body) => request('/events', { body, status: 201 })));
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

test('backend publishes measurements and forwards filters and errors', { skip: !backend }, async () => {
	const host = backend;
	const ingest = await request('/records', { host, body: { records: ['hello'] }, status: 201 });
	const search = await request('/search', { host, body: { pattern: 'hello' } });
	const path = '/metrics?mode=none&operation=search';
	const report = await request(path, { host });
	assert.deepEqual(report, await request(path));
	assert.equal(report.groups[0].count, 1);
	assert.equal(report.groups[0].durationMs.avg, search.execution.durationMs);
	assert.equal(report.groups[0].storedBytes, ingest.storedBytes);
	await request('/metrics?mode=invalid', { host, status: 400 });
});
