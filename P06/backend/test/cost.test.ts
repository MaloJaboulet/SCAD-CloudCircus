import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app';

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
