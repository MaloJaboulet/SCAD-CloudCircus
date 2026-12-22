import { test } from 'node:test';
import { createApp } from '../src/app';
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
