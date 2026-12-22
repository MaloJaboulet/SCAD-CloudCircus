import { Hono } from 'hono';
import type { BackendEnv } from '../app';
import { notImplemented } from '../problem';

export const data = new Hono<BackendEnv>();

// POST /records (ingestRecords)
// TODO: read RequestBody<'ingestRecords'> (IngestRequest), store the records,
//       return 201 with IngestResult. 400 = malformed, 413 = memory limit exceeded.
data.post('/records', notImplemented('ingestRecords'));

// DELETE /records (clearRecords)
// TODO: delete all records and free their memory, return 204 without body.
data.delete('/records', notImplemented('clearRecords'));

// POST /search (search)
// TODO: read RequestBody<'search'> (SearchRequest), return SearchResult.
//       422 = regex search not supported by the active configuration.

// TEST CODE: Write metrics for search operation
// REMOVE when search is implemented
data.post('/search', async (c) => {
	const { writeMetrics } = c.var;
	const written = await writeMetrics({
		timestamp: new Date().toISOString(),
		operation: 'search',
		flavour: c.var.runtime === 'wasm' ? 'wasm' : 'container',
		configuration: { mode: 'none' },
		rawBytes: 8192,
		storedBytes: 8192,
		execution: { durationMs: 4.25, decompressionRequired: false, peakTemporaryMemoryBytes: 0 },
	});
	if (written) c.header('X-Sample-Metric-Written', 'true');

	return notImplemented('search')(c);
});

// POST /count (countMatches)
// TODO: read RequestBody<'countMatches'> (PatternQuery), return CountResult.
data.post('/count', notImplemented('countMatches'));
