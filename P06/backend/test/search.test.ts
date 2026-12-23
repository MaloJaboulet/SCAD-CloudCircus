import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app';
import type { MetricsStore } from '../src/core/metrics';
import { createNodeCompressor } from '../src/node-compression';
import type { CompressionConfig, MetricEvent } from '../src/types';

const configurations: CompressionConfig[] = [
	{ mode: 'none' },
	{ mode: 'conventional', conventional: { algorithm: 'gzip', level: 6 } },
	{ mode: 'conventional', conventional: { algorithm: 'zstd', level: 3 } },
	{ mode: 'searchable', searchable: { technique: 'fm-index' } },
];

function createClient(metricsStore?: MetricsStore) {
	const app = createApp('docker', metricsStore, createNodeCompressor);
	return (method: string, path: string, body: unknown) => app.request(path, { method, body: JSON.stringify(body) });
}

for (const configuration of configurations) {
	test(`search and count with ${configuration.conventional?.algorithm ?? configuration.mode}`, async () => {
		const send = createClient();
		// Records are added before and after the switch, so converted and new data are both searched.
		await send('POST', '/records', { records: ['ERROR out of memory', 'aaa'] });
		await send('PUT', '/configuration', configuration);
		await send('POST', '/records', { records: ['Grüsse, error a.c'] });

		const cases: [query: object, expected: [recordId: number, offset: number][]][] = [
			[{ pattern: 'ERROR' }, [[0, 0]]],
			[{ pattern: 'ERROR', caseSensitive: false }, [[0, 0], [2, 8]]],
			[{ pattern: 'aa' }, [[1, 0], [1, 1]]],
			[{ pattern: 'a.c' }, [[2, 14]]],
			[{ pattern: 'missing' }, []],
		];
		for (const [query, expected] of cases) {
			const result = await (await send('POST', '/search', query)).json();
			assert.deepEqual(result.matches.map((match: any) => [match.recordId, match.offset]), expected);
			assert.equal(result.execution.decompressionRequired, configuration.mode === 'conventional');
			assert.equal((await (await send('POST', '/count', query)).json()).matchCount, expected.length);
		}

		const limited = await (await send('POST', '/search', { pattern: 'aa', limit: 1 })).json();
		assert.deepEqual([limited.matches.length, limited.matchCount, limited.truncated], [1, 2, true]);

		const regex = await send('POST', '/search', { pattern: 'a{3}$', patternType: 'regex' });
		if (configuration.mode === 'searchable') assert.equal(regex.status, 422);
		else assert.deepEqual((await regex.json()).matches, [{ recordId: 1, offset: 0, snippet: 'aaa', snippetOffset: 0, matchLength: 3 }]);
	});

	test(`snippets with ${configuration.conventional?.algorithm ?? configuration.mode}`, async () => {
		const send = createClient();
		await send('PUT', '/configuration', configuration);
		const filler = 'x'.repeat(50);
		const records = [
			'Hello',
			`${filler}hello${filler}`,
			`…ä€😀 hello 😀€ä…`,
			// The emojis lie across the 40 character border and must not be cut in half.
			`😀${'x'.repeat(39)}hello${'x'.repeat(39)}😀`,
		];
		await send('POST', '/records', { records });
		const search = async (query: object) => (await (await send('POST', '/search', query)).json()).matches;

		const side = 'x'.repeat(40);
		assert.deepEqual(await search({ pattern: 'hello', caseSensitive: false }), [
			{ recordId: 0, offset: 0, snippet: 'Hello', snippetOffset: 0, matchLength: 5 },
			{ recordId: 1, offset: 50, snippet: `…${side}hello${side}…`, snippetOffset: 10, matchLength: 5 },
			{ recordId: 2, offset: 6, snippet: records[2], snippetOffset: 0, matchLength: 5 },
			{ recordId: 3, offset: 41, snippet: `…${'x'.repeat(39)}hello${'x'.repeat(39)}…`, snippetOffset: 2, matchLength: 5 },
		]);

		// Very long matches are cut off, but report their full length.
		const long = 'y'.repeat(300);
		await send('POST', '/records', { records: [`a${long}b`] });
		assert.deepEqual(await search({ pattern: long }), [
			{ recordId: 4, offset: 1, snippet: `a${'y'.repeat(200)}…`, snippetOffset: 0, matchLength: 300 },
		]);

		// Every returned match has a snippet, also with a high limit.
		await send('DELETE', '/records', undefined);
		await send('POST', '/records', { records: Array.from({ length: 10_000 }, (_, i) => `line ${i}`) });
		const all = await search({ pattern: 'line', limit: 10_000 });
		assert.equal(all.length, 10_000);
		assert.ok(all.every((match: any) => match.snippet === `line ${match.recordId}`));
	});
}

test('POST /search rejects invalid requests', async () => {
	const send = createClient();
	for (const body of [{}, { pattern: '' }, { pattern: 'a', limit: 0 }, { pattern: '(', patternType: 'regex' }]) {
		assert.equal((await send('POST', '/search', body)).status, 400);
	}
});

test('WASM rejects conventional compression', async () => {
	const response = await createApp('wasm').request('/configuration', { method: 'PUT', body: JSON.stringify(configurations[1]) });
	assert.equal(response.status, 422);
});

test('every operation writes metrics, and still answers if that fails', async () => {
	const events: MetricEvent[] = [];
	const send = createClient({ write: async (event) => void events.push(event) });
	await send('POST', '/records', { records: ['a'] });
	await send('PUT', '/configuration', configurations[1]);
	await send('POST', '/search', { pattern: 'a' });
	await send('POST', '/count', { pattern: 'a' });
	assert.deepEqual(events.map((event) => event.operation), ['ingest', 'reconfigure', 'search', 'count']);
	assert.deepEqual(events.map((event) => event.configuration.mode), ['none', 'conventional', 'conventional', 'conventional']);
	assert.ok(events.every((event) => event.rawBytes === 1 && event.execution.peakTemporaryMemoryBytes !== undefined));

	const sendFailing = createClient({ write: () => Promise.reject(new Error('Firestore is down')) });
	assert.equal((await sendFailing('POST', '/records', { records: ['a'] })).status, 201);
	assert.equal((await sendFailing('PUT', '/configuration', configurations[1])).status, 200);
	assert.equal((await sendFailing('POST', '/search', { pattern: 'a' })).status, 200);
});
