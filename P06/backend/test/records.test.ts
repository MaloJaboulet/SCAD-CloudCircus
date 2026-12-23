import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app';

test('POST /records appends records in memory and DELETE /records clears them', async () => {
	const app = createApp('docker');
	const postRecords = (records: string[]) =>
		app.request('/records', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ records }),
		});

	const first = await postRecords(['one', 'two']);
	const firstJson = await first.json();
	assert.equal(first.status, 201);
	assert.equal(firstJson.ingestedRecords, 2);
	assert.equal(firstJson.ingestedRawBytes, 6);
	assert.equal(firstJson.ingestedStoredBytes, 6);
	assert.equal(firstJson.totalRecords, 2);

	console.log(firstJson);

	const appended = await postRecords(['three']);
	const appendedJson = await appended.json();
	assert.equal(appended.status, 201);
	assert.equal(appendedJson.ingestedRecords, 1);
	assert.equal(appendedJson.ingestedRawBytes, 5);
	assert.equal(appendedJson.ingestedStoredBytes, 5);
	assert.equal(appendedJson.totalRecords, 3);
	assert.equal(appendedJson.rawBytes, 11);

	console.log(appendedJson);

	const deleted = await app.request('/records', { method: 'DELETE' });
	assert.equal(deleted.status, 204);
	assert.equal(await deleted.text(), '');

	const afterDelete = await postRecords(['new']);
	assert.equal((await afterDelete.json()).rawBytes, 3);
});

test('POST /records rejects malformed and invalid payloads', async () => {
	const app = createApp('docker');
	for (const body of ['{', JSON.stringify({ records: [] }), JSON.stringify({ records: [1] })]) {
		const response = await app.request('/records', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body,
		});
		assert.equal(response.status, 400);
		assert.match(response.headers.get('content-type') ?? '', /application\/problem\+json/);
	}
});
