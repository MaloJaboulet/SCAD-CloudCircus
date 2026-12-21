import { Hono } from 'hono';
import { notImplemented } from '../problem';

export const data = new Hono();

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
data.post('/search', notImplemented('search'));

// POST /count (countMatches)
// TODO: read RequestBody<'countMatches'> (PatternQuery), return CountResult.
data.post('/count', notImplemented('countMatches'));
