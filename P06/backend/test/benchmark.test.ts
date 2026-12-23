import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FmIndex } from '../src/search/fm-index';
import { PlainBlock, utf8Length } from '../src/search/blocks';
import { benchmarkRecords } from '../src/util/benchmark-records';
import { StorageService } from '../src/util/storageservice';

const gzip = { mode: 'conventional', conventional: { level: 6, algorithm: 'gzip' } } as const;
const plain = { mode: 'none' } as const;

test('benchmarks cache measurements by configuration and invalidate on every storage change', () => {
	let builds = 0;
	let searches = 0;
	const storage = new StorageService(() => ({
		compress(bytes) { builds++; return bytes; },
		decompress(bytes) { searches++; return bytes; },
	}));
	const benchmark = storage.createBenchmarker();
	storage.ingest(['the first error']);
	const status = storage.getStatus();
	const result = benchmark(gzip);
	assert.equal(result.rawSizeBytes, status.rawSizeBytes);
	assert.equal(result.sampled, false);
	assert.ok(result.avgSearchDurationMs >= 0);
	assert.ok(searches > 0);
	const previousSearches = searches;
	assert.deepEqual(storage.getStatus(), status);
	assert.deepEqual(storage.createBenchmarker()({ mode: 'conventional', conventional: { algorithm: 'gzip', level: 6 } }), result);
	assert.equal(builds, 1);
	assert.equal(searches, previousSearches);
	benchmark({ ...gzip, conventional: { ...gzip.conventional, level: 9 } });
	assert.equal(builds, 2);
	storage.ingest(['😀']);
	assert.equal(benchmark(gzip).rawSizeBytes, result.rawSizeBytes + 4);
	assert.equal(builds, 3);
	storage.reconfigure(plain);
	benchmark(gzip);
	assert.equal(builds, 4);
	storage.clear();
	assert.equal(benchmark(gzip).rawSizeBytes, 0);
	storage.ingest(['new']);
	assert.equal(benchmark(gzip).rawSizeBytes, 3);
	assert.equal(builds, 5);
});

test('multiple alternatives share one lazy decode and cached requests skip it entirely', () => {
	let decodes = 0;
	const storage = new StorageService(() => ({
		compress: bytes => bytes,
		decompress(bytes) { decodes++; return bytes; },
	}));
	storage.reconfigure(gzip);
	storage.ingest(['the error']);
	const benchmark = storage.createBenchmarker();
	assert.equal(decodes, 0);
	const index = { mode: 'searchable', searchable: { technique: 'fm-index' } } as const;
	benchmark(plain);
	benchmark(index);
	storage.createBenchmarker()(plain);
	assert.equal(decodes, 1);
});

test('20 MB is inclusive and a single oversized UTF-8 record is clipped on a character boundary', () => {
	const storage = new StorageService();
	storage.ingest(['a'.repeat(20_000_000)]);
	assert.equal(storage.createBenchmarker()(plain).sampled, false);
	const block = new PlainBlock(['€'.repeat(6_666_667)]);
	const records = benchmarkRecords([block], block.rawBytes);
	assert.equal(utf8Length(records), 19_999_998);
	assert.ok(!records[0].includes('�'));
	storage.ingest(['x']);
	const sampled = storage.createBenchmarker()(plain);
	assert.equal(sampled.sampled, true);
	assert.equal(sampled.rawSizeBytes, 20_000_000);
});

test('sampling spreads the byte budget across ingestions and skips untouched blocks', () => {
	const blocks = Array.from({ length: 32 }, (_, i) => new PlainBlock([String.fromCharCode(65 + i).repeat(1_250_000)]));
	blocks[1].toRecords = () => { throw new Error('unselected block decoded'); };
	const sample = benchmarkRecords(blocks, 40_000_000);
	assert.equal(utf8Length(sample), 20_000_000);
	assert.equal(sample[0][0], 'A');
	assert.equal(sample.at(-1)?.[0], String.fromCharCode(96));
});

test('a single oversized record contributes text from later regions too', () => {
	const block = new PlainBlock(['x'.repeat(21_000_000) + '😀'.repeat(3_000_000)]);
	const sample = benchmarkRecords([block], block.rawBytes);
	assert.ok(sample.at(-1)?.startsWith('😀'));
	assert.ok(utf8Length(sample) <= 20_000_000);
});

test('bounded FM-index decoding can begin inside a multibyte character', () => {
	const index = new FmIndex(['first', '😀abc', 'end']);
	assert.equal(index.rawBytes, 15);
	assert.deepEqual(index.toRecords(10), ['abc', 'end']);
	assert.deepEqual(index.toRecords(), ['first', '😀abc', 'end']);
});
