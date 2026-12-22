import { Hono } from 'hono';
import type { StorageService } from '../util/storageservice';
import { problem, notImplemented } from '../problem';
import type { IngestRequest } from '../types';

export function createDataRoutes(storage: StorageService) {
    const data = new Hono();

    data.post('/records', async (c) => {
        let body: unknown;
        try {
            body = await c.req.json();
        } catch {
            return problem(c, 400, 'Bad Request', 'Request body must be valid JSON.');
        }

        if (!isIngestRequest(body)) {
            return problem(c, 400, 'Bad Request', 'Request body must contain a non-empty array of string records.');
        }

				const result = storage.ingest(body.records)
        return c.json(result, 201);
    });

    data.delete('/records', (c) => {
        storage.clear();
        return c.body(null, 204);
    });

    // POST /search (search)
    // TODO: read RequestBody<'search'> (SearchRequest), return SearchResult.
    //       422 = regex search not supported by the active configuration.
    data.post('/search', notImplemented('search'));

    // POST /count (countMatches)
    // TODO: read RequestBody<'countMatches'> (PatternQuery), return CountResult.
    data.post('/count', notImplemented('countMatches'));

    return data;
}

function isIngestRequest(body: unknown): body is IngestRequest {
	return (
		typeof body === 'object' &&
		body !== null &&
		'records' in body &&
		Array.isArray(body.records) &&
		body.records.length > 0 &&
		body.records.every((record: unknown) => typeof record === 'string')
	);
}
