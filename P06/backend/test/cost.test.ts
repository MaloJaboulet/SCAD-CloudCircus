import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app';
import { createNodeCompressor } from '../src/node-compression';

const customAssumptions = {
	currency: 'EUR',
	region: 'custom',
	storageDurationDays: 60,
	searchesPerDay: 0,
	ramPricePerGbMonth: 10,
	cpuPricePerVcpuHour: 0.1,
};

const gzip = { mode: 'conventional', conventional: { algorithm: 'gzip', level: 6 } };

test('GET /cost prices the current RAM and applies overrides to one report', async () => {
	const app = createApp('docker');
	await app.request('/records', {
		method: 'POST',
		body: JSON.stringify({ records: ['Zürich'] }),
	});

	const response = await app.request('/cost?storageDurationDays=15&searchesPerDay=0.5');
	assert.equal(response.status, 200);
	const report = await response.json();
	assert.equal(report.currency, 'CHF');
	assert.equal(report.assumptions.region, 'zurich');
	assert.equal(report.assumptions.storageDurationDays, 15);
	assert.equal(report.assumptions.searchesPerDay, 0.5);
	assert.ok(Math.abs(report.assumptions.ramPricePerGbMonth - 5.0114393) < 1e-7);
	assert.equal(report.assumptions.cpuPricePerVcpuHour, 0.0672624);
	assert.equal(report.cheapestIndex, 0);
	const memoryCost = (7 / 1e9) * report.assumptions.ramPricePerGbMonth * 0.5;
	assert.deepEqual(report.items, [{
		configuration: { mode: 'none' },
		storedBytes: 7,
		reservedTemporaryBytes: 0,
		peakMemoryBytes: 7,
		compressionRatio: 1,
		memoryCost,
		computeCost: 0,
		totalCost: memoryCost,
	}]);

	const defaults = await (await app.request('/cost')).json();
	assert.equal(defaults.assumptions.storageDurationDays, 30);
	assert.equal(defaults.assumptions.searchesPerDay, 5);
	assert.equal(defaults.items[0].memoryCost, memoryCost * 2);

	const assumptions = await app.request('/cost/assumptions');
	assert.equal(assumptions.status, 200);
	assert.match(assumptions.headers.get('content-type') ?? '', /application\/json/);
	assert.deepEqual(await assumptions.json(), defaults.assumptions);
});

test('GET /cost uses the active FM-index size and measures searches on the current data', async () => {
	const app = createApp('docker');
	await app.request('/records', {
		method: 'POST',
		body: JSON.stringify({ records: ['abc'.repeat(1_000)] }),
	});
	const configuration = { mode: 'searchable', searchable: { technique: 'fm-index' } };
	const reconfigured = await app.request('/configuration', { method: 'PUT', body: JSON.stringify(configuration) });
	assert.equal(reconfigured.status, 200);
	const { status } = await reconfigured.json();
	assert.equal(status.recordCount, 1);
	assert.ok(status.storedSizeBytes < status.rawSizeBytes);

	const durations = [];
	for (const pattern of ['abc', 'missing']) {
		const response = await app.request('/search', { method: 'POST', body: JSON.stringify({ pattern }) });
		assert.equal(response.status, 200);
		durations.push((await response.json()).execution.durationMs);
	}
	const avgSearchDurationMs = (durations[0] + durations[1]) / 2;
	const { assumptions, items: [item] } = await (await app.request('/cost')).json();
	assert.deepEqual(item.configuration, configuration);
	assert.equal(item.storedBytes, status.storedSizeBytes);
	assert.equal(item.compressionRatio, status.rawSizeBytes / status.storedSizeBytes);
	assert.equal(item.avgSearchDurationMs, avgSearchDurationMs);
	assert.equal(item.computeCost, (avgSearchDurationMs / 3_600_000) * assumptions.cpuPricePerVcpuHour * 5 * 30);
	assert.equal(item.totalCost, item.memoryCost + item.computeCost);

	await app.request('/records', { method: 'DELETE' });
	const { items: [emptyItem] } = await (await app.request('/cost')).json();
	assert.equal(emptyItem.storedBytes, 0);
	assert.equal(emptyItem.avgSearchDurationMs, undefined);
	assert.equal(emptyItem.totalCost, 0);
});

test('GET /cost rejects invalid overrides as problem JSON', async () => {
	const app = createApp('docker');
	for (const query of ['storageDurationDays=0', 'storageDurationDays=1.5', 'searchesPerDay=-1', 'searchesPerDay=', 'searchesPerDay=Infinity']) {
		const response = await app.request(`/cost?${query}`);
		assert.equal(response.status, 400);
		assert.match(response.headers.get('content-type') ?? '', /application\/problem\+json/);
	}
});

test('PUT /cost/assumptions replaces the assumptions across requests and rejects invalid replacements', async () => {
	const state = new Map<string, string>();
	const response = await createApp('wasm', undefined, undefined, state).request('/cost/assumptions', {
		method: 'PUT', body: JSON.stringify(customAssumptions),
	});
	assert.equal(response.status, 200);
	assert.deepEqual(await response.json(), customAssumptions);

	const app = createApp('wasm', undefined, undefined, state);
	for (const body of ['{', '{}', JSON.stringify({ ...customAssumptions, ramPricePerGbMonth: -1 })]) {
		const invalid = await app.request('/cost/assumptions', { method: 'PUT', body });
		assert.equal(invalid.status, 400);
	}
	assert.deepEqual(await (await app.request('/cost/assumptions')).json(), customAssumptions);
	const report = await (await app.request('/cost?searchesPerDay=1')).json();
	assert.deepEqual(report.assumptions, { ...customAssumptions, searchesPerDay: 1 });
	const estimate = await app.request('/cost/estimate', {
		method: 'POST', body: JSON.stringify({ configurations: [{ mode: 'none' }], rawSizeBytes: 1e9 }),
	});
	assert.equal(estimate.status, 200);
	const estimateReport = await estimate.json();
	assert.deepEqual(estimateReport.assumptions, customAssumptions);
	assert.equal(estimateReport.items[0].totalCost, 20);
});

test('POST /cost/estimate measures alternatives and preserves the live records and assumptions', async () => {
	const app = createApp('docker', undefined, createNodeCompressor);
	await app.request('/records', { method: 'POST', body: JSON.stringify({ records: ['abc'.repeat(1_000)] }) });
	const before = await (await app.request('/status')).json();
	const fmIndex = { mode: 'searchable', searchable: { technique: 'fm-index' } };
	const configurations = [gzip, { mode: 'none' }, fmIndex];
	const response = await app.request('/cost/estimate', {
		method: 'POST', body: JSON.stringify({ configurations, assumptions: customAssumptions }),
	});
	assert.equal(response.status, 200);
	const report = await response.json();
	assert.deepEqual(report.assumptions, customAssumptions);
	assert.deepEqual(report.items.map((item: { configuration: unknown }) => item.configuration), configurations);
	assert.equal(report.items[1].storedBytes, before.rawSizeBytes);
	assert.ok(report.items[0].storedBytes < before.rawSizeBytes);
	assert.ok(report.items[0].reservedTemporaryBytes >= before.rawSizeBytes);
	assert.equal(report.items[0].peakMemoryBytes, report.items[0].storedBytes + report.items[0].reservedTemporaryBytes);
	assert.equal(report.items[2].reservedTemporaryBytes, 0);
	assert.equal(report.cheapestIndex, 2);
	assert.deepEqual(await (await app.request('/status')).json(), before);
	assert.equal((await (await app.request('/cost/assumptions')).json()).currency, 'CHF');

	const hypothetical = await app.request('/cost/estimate', {
		method: 'POST', body: JSON.stringify({ configurations, rawSizeBytes: before.rawSizeBytes * 2 }),
	});
	assert.equal(hypothetical.status, 200);
	const scaled = await hypothetical.json();
	assert.equal(scaled.items[0].storedBytes, report.items[0].storedBytes * 2);
	assert.equal(scaled.items[0].reservedTemporaryBytes, report.items[0].reservedTemporaryBytes * 2);
});

test('POST /cost/estimate validates requests and estimates hypothetical data without allocating it', async () => {
	const app = createApp('docker', undefined, createNodeCompressor);
	const estimate = (body: unknown) => app.request('/cost/estimate', { method: 'POST', body: JSON.stringify(body) });
	for (const body of [{ configurations: [] }, { configurations: [{ mode: 'none' }], rawSizeBytes: -1 }, { configurations: [null] }, { configurations: [{ mode: 'searchable', searchable: { technique: 'unknown' } }] }]) {
		const result = await estimate(body);
		assert.equal(result.status, 400);
		assert.match(result.headers.get('content-type') ?? '', /application\/problem\+json/);
	}
	const unsupported = await estimate({ configurations: [{ mode: 'conventional', conventional: { algorithm: 'gzip', level: 10 } }] });
	assert.equal(unsupported.status, 422);
	const result = await estimate({ configurations: [gzip, { mode: 'none' }], rawSizeBytes: 1e12 });
	assert.equal(result.status, 200);
	const { items, cheapestIndex } = await result.json();
	assert.equal(items[0].storedBytes, 1e12);
	assert.equal(items[0].reservedTemporaryBytes, 1e12);
	assert.equal(items[1].peakMemoryBytes, 1e12);
	assert.equal(cheapestIndex, 1);
});
