import assert from 'node:assert/strict';
import test from 'node:test';
import { Query, Timestamp } from '@google-cloud/firestore';
import { createFirestoreMetricsStore } from '../src/firestore-metrics';
import { createFirestoreRestMetricsStore } from '../src/firestore-rest-metrics';
import { searchLookup } from '../src/firestore-lookup';
import type { MetricEvent } from '../src/types';

const event: MetricEvent = {
	timestamp: '2026-12-23T00:00:00.000Z',
	operation: 'search',
	flavour: 'wasm',
	configuration: { mode: 'searchable', searchable: { technique: 'fm-index' } },
	rawBytes: 2000,
	storedBytes: 980,
	execution: { durationMs: 1.5, decompressionRequired: false, peakTemporaryMemoryBytes: 0 },
};

test('a slow Firestore read times out so local benchmarking can proceed', async (t) => {
	t.mock.timers.enable({ apis: ['setTimeout'] });
	const lookup = searchLookup(() => new Promise(() => {}));
	const pending = lookup(event.configuration, event.flavour, event.rawBytes);
	t.mock.timers.tick(2000);
	await assert.rejects(pending, /timed out/);
});

test('REST lookup reuses the stored event format and only relaxes size after an exact miss', async (t) => {
	const store = createFirestoreRestMetricsStore('project', 'db', 'test-token');
	const queries: Record<string, unknown>[] = [];
	let document: unknown;
	t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
		assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer test-token');
		const body = JSON.parse(String(options.body));
		if (url.endsWith('/documents/metrics')) {
			document = body;
			return Response.json({});
		}
		assert.ok(url.endsWith('/documents:runQuery'));
		const { from, limit, where } = body.structuredQuery;
		assert.deepEqual(from, [{ collectionId: 'metrics' }]);
		assert.equal(limit, 32);
		assert.equal(where.compositeFilter.op, 'AND');
		const filters: Record<string, unknown> = {};
		for (const { fieldFilter } of where.compositeFilter.filters) {
			assert.equal(fieldFilter.op, 'EQUAL');
			filters[fieldFilter.field.fieldPath] = fieldFilter.value;
		}
		queries.push(filters);
		return Response.json(filters.rawBytes ? [{ readTime: event.timestamp }] : [{ document }]);
	});
	await store.write(event);
	assert.deepEqual(await store.lookup!(event.configuration, 'wasm', 1000), [event]);
	const profile = {
		operation: { stringValue: 'search' },
		flavour: { stringValue: 'wasm' },
		'configuration.mode': { stringValue: 'searchable' },
		'configuration.searchable.technique': { stringValue: 'fm-index' },
	};
	assert.deepEqual(queries, [{ ...profile, rawBytes: { integerValue: '1000' } }, profile]);
});

test('Node lookup matches algorithm and level and stops on an exact hit', async (t) => {
	const store = createFirestoreMetricsStore('test-project');
	const configuration = { mode: 'conventional', conventional: { algorithm: 'zstd', level: 9 } } as const;
	const hit = { ...event, configuration, flavour: 'container' };
	const where = t.mock.method(Query.prototype, 'where');
	const get = t.mock.method(Query.prototype, 'get', async () => ({
		docs: [{ data: () => ({ ...hit, timestamp: Timestamp.fromDate(new Date(hit.timestamp)) }) }],
	}));
	assert.deepEqual(await store.lookup!(configuration, 'container', 2000), [hit]);
	assert.equal(get.mock.callCount(), 1);
	assert.deepEqual(where.mock.calls.map((call) => call.arguments), [
		['operation', '==', 'search'],
		['flavour', '==', 'container'],
		['configuration.mode', '==', 'conventional'],
		['configuration.conventional.algorithm', '==', 'zstd'],
		['configuration.conventional.level', '==', 9],
		['rawBytes', '==', 2000],
	]);
});
