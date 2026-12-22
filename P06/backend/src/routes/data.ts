import { Hono, type Context } from 'hono';
import type { BackendEnv } from '../app';
import type { StorageService } from '../util/storageservice';
import { problem, notImplemented } from '../problem';
import type { IngestRequest, SearchRequest } from '../types';

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 10_000;

export function createDataRoutes(storage: StorageService) {
    const data = new Hono<BackendEnv>();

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

    // TODO: search and count without compression and with conventional compression.
    data.post('/search', async (c) => {
        if (!storage.isSearchable) return notImplemented('search')(c);
        const query = await readQuery(c);
        if (query instanceof Response) return query;
        return c.json(storage.search(query.pattern, query.limit ?? DEFAULT_LIMIT, query.caseSensitive ?? true));
    });

    data.post('/count', async (c) => {
        if (!storage.isSearchable) return notImplemented('countMatches')(c);
        const query = await readQuery(c);
        if (query instanceof Response) return query;
        return c.json(storage.count(query.pattern, query.caseSensitive ?? true));
    });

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

/** Reads the body of a search or count request. Returns an error response if it is invalid or asks for a regex. */
async function readQuery(c: Context): Promise<SearchRequest | Response> {
	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return problem(c, 400, 'Bad Request', 'Request body must be valid JSON.');
	}
	if (!isSearchRequest(body)) {
		return problem(c, 400, 'Bad Request', 'Request body must contain a non-empty pattern and only valid options.');
	}
	if (body.patternType === 'regex') {
		return problem(c, 422, 'Unprocessable Content', 'Searchable compression supports substring search only, not regex.');
	}
	return body;
}

function isSearchRequest(body: unknown): body is SearchRequest {
	if (typeof body !== 'object' || body === null) return false;
	const { pattern, patternType, caseSensitive, limit } = body as Record<string, unknown>;
	return (
		typeof pattern === 'string' &&
		pattern.length > 0 &&
		(patternType === undefined || patternType === 'substring' || patternType === 'regex') &&
		(caseSensitive === undefined || typeof caseSensitive === 'boolean') &&
		(limit === undefined || (typeof limit === 'number' && Number.isInteger(limit) && limit >= 1 && limit <= MAX_LIMIT))
	);
}
