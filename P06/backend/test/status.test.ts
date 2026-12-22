// @ts-ignore
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app';

test('GET /status reports the current configuration and storage statistics', async () => {
	const app = createApp('docker');
	const emptyStatus = await app.request('/status');

	assert.equal(emptyStatus.status, 200);
	assert.match(emptyStatus.headers.get('content-type') ?? '', /application\/json/);
	assert.deepEqual(await emptyStatus.json(), {
		configuration: { mode: 'none' },
		recordCount: 0,
		rawSizeBytes: 0,
		storedSizeBytes: 0,
		reservedTemporaryBytes: 0,
	});

	await app.request('/records', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ records: ['one', 'two'] }),
	});
	const configuration = { mode: 'conventional', conventional: { algorithm: 'gzip', level: 6 } };
	await app.request('/configuration', {
		method: 'PUT',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(configuration),
	});

	const updatedStatus = await app.request('/status');

	assert.equal(updatedStatus.status, 200);
	assert.deepEqual(await updatedStatus.json(), {
		configuration,
		recordCount: 2,
		rawSizeBytes: 6,
		storedSizeBytes: 6,
		reservedTemporaryBytes: 0,
	});
});
