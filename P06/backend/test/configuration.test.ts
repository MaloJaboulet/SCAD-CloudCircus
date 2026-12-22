import { test } from 'node:test';
import { createApp } from '../src/app';
import { createNodeCompressor } from '../src/node-compression';
// @ts-ignore
import assert from 'node:assert/strict';

const configurationOptions = [
	{
		label: 'Uncompressed',
		configuration: { mode: 'none' },
		supportsSubstringSearch: true,
		supportsRegexSearch: true,
		requiresDecompressionForSearch: false,
	},
	{
		label: 'gzip level 6',
		configuration: { mode: 'conventional', conventional: { algorithm: 'gzip', level: 6 } },
		supportsSubstringSearch: true,
		supportsRegexSearch: true,
		requiresDecompressionForSearch: true,
	},
	{
		label: 'zstd level 3',
		configuration: { mode: 'conventional', conventional: { algorithm: 'zstd', level: 3 } },
		supportsSubstringSearch: true,
		supportsRegexSearch: true,
		requiresDecompressionForSearch: true,
	},
	{
		label: 'FM-index',
		configuration: { mode: 'searchable', searchable: { technique: 'fm-index' } },
		supportsSubstringSearch: true,
		supportsRegexSearch: false,
		requiresDecompressionForSearch: false,
	},
];

test('Docker GET /configurations lists presets and their search capabilities', async () => {
	const app = createApp('docker');
	const response = await app.request('/configurations');
	const configurations = await response.json();

	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type') ?? '', /application\/json/);
	assert.deepEqual(configurations, configurationOptions);
});

test('Wasm GET /configurations lists presets and their search capabilities', async () => {
	const app = createApp('wasm');
	const response = await app.request('/configurations');
	const configurations = await response.json();

	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type') ?? '', /application\/json/);
	assert.deepEqual(configurations, configurationOptions);
});


test('Docker GET /algorithms lists supported compression algorithms and their level ranges', async () => {
	const app = createApp('docker');
	const response = await app.request('/algorithms');
	const algorithms = await response.json();

	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type') ?? '', /application\/json/);
	assert.deepEqual(algorithms, [
		{ name: 'gzip', minLevel: 1, maxLevel: 9, defaultLevel: 6 },
		{ name: 'zstd', minLevel: 1, maxLevel: 22, defaultLevel: 3 },
	]);
});

test('Wasm GET /algorithms lists supported compression algorithms and their level ranges', async () => {
	const app = createApp('wasm');
	const response = await app.request('/algorithms');
	const algorithms = await response.json();

	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type') ?? '', /application\/json/);
	assert.deepEqual(algorithms, [
		{ name: 'gzip', minLevel: 1, maxLevel: 9, defaultLevel: 6 },
		{ name: 'zstd', minLevel: 1, maxLevel: 22, defaultLevel: 3 },
	]);
});

test('Docker GET /configuration returns the active compression configuration', async () => {
	const app = createApp('docker');
	const response = await app.request('/configuration');

	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type') ?? '', /application\/json/);
	assert.deepEqual(await response.json(), { mode: 'none' });
});

test('Wasm GET /configuration returns the active compression configuration', async () => {
	const app = createApp('wasm');
	const response = await app.request('/configuration');

	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type') ?? '', /application\/json/);
	assert.deepEqual(await response.json(), { mode: 'none' });
});

test('PUT /configuration updates the active configuration and reports storage status', async () => {
	const app = createApp('docker', undefined, createNodeCompressor);
	await app.request('/records', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ records: ['one', 'two'] }),
	});

	const newConfiguration = { mode: 'conventional', conventional: { algorithm: 'gzip', level: 6 } };
	const response = await app.request('/configuration', {
		method: 'PUT',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(newConfiguration),
	});
	const result = await response.json();

	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type') ?? '', /application\/json/);
	assert.deepEqual(result.status.configuration, newConfiguration);
	assert.equal(result.status.recordCount, 2);
	assert.equal(result.status.rawSizeBytes, 6);
	assert.ok(result.status.storedSizeBytes > 0);
	assert.equal(result.status.reservedTemporaryBytes, JSON.stringify(['one', 'two']).length);
	assert.equal(result.execution.decompressionRequired, false);
	assert.deepEqual(await (await app.request('/configuration')).json(), newConfiguration);
});

test('PUT /configuration rejects malformed bodies and unsupported configurations', async () => {
	const app = createApp('docker');
	const putConfiguration = (body: string) =>
		app.request('/configuration', {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body,
		});

	for (const body of ['{', JSON.stringify({ mode: 'unknown' }), JSON.stringify({ mode: 'conventional', conventional: { algorithm: 'gzip' } })]) {
		const response = await putConfiguration(body);
		assert.equal(response.status, 400);
		assert.match(response.headers.get('content-type') ?? '', /application\/problem\+json/);
	}

	for (const configuration of [
		{ mode: 'conventional', conventional: { algorithm: 'gzip', level: 10 } },
		{ mode: 'searchable', searchable: { technique: 'compressed-suffix-array' } },
		{ mode: 'computable', searchable: { technique: 'fm-index' } },
	]) {
		const response = await putConfiguration(JSON.stringify(configuration));
		assert.equal(response.status, 422);
		assert.match(response.headers.get('content-type') ?? '', /application\/problem\+json/);
	}

	assert.deepEqual(await (await app.request('/configuration')).json(), { mode: 'none' });
});
