import { Hono, type Context } from 'hono';
import type { BackendEnv } from '../app';
import type { StorageService } from '../util/storageservice';
import { problem } from '../problem';
import { toRegExp } from '../search/blocks';
import type { CountResult, ExecutionInfo, IngestRequest, OperationType, SearchRequest, SearchResult } from '../types';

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

    data.post('/search', async (c) => {
        const query = await readQuery(c, storage);
        if (query instanceof Response) return query;
        const result = storage.search(query, query.limit ?? DEFAULT_LIMIT);
        await recordMetrics(c, storage, 'search', result.execution);
        return c.json<SearchResult>(result);
    });

    data.post('/count', async (c) => {
        const query = await readQuery(c, storage);
        if (query instanceof Response) return query;
        const result = storage.count(query);
        await recordMetrics(c, storage, 'count', result.execution);
        return c.json<CountResult>(result);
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

/** Writes one metric event. A failed write is only logged, so the request is still answered. */
async function recordMetrics(c: Context<BackendEnv>, storage: StorageService, operation: OperationType, execution: ExecutionInfo) {
	const { configuration, rawSizeBytes, storedSizeBytes } = storage.getStatus();
	try {
		const written = await c.var.writeMetrics({
			timestamp: new Date().toISOString(),
			operation,
			flavour: c.var.runtime === 'wasm' ? 'wasm' : 'container',
			configuration,
			rawBytes: rawSizeBytes,
			storedBytes: storedSizeBytes,
			execution,
		});
		if (written) c.header('X-Sample-Metric-Written', 'true');
	} catch (err) {
		console.error(`Could not write ${operation} metrics:`, err);
	}
}

/** Reads the body of a search or count request. Returns an error response if it is invalid or not supported. */
async function readQuery(c: Context, storage: StorageService): Promise<SearchRequest | Response> {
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
		if (storage.getConfiguration().mode === 'searchable') {
			return problem(c, 422, 'Unprocessable Content', 'Searchable compression supports substring search only, not regex.');
		}
		try {
			toRegExp(body);
		} catch {
			return problem(c, 400, 'Bad Request', 'The pattern is not a valid regular expression.');
		}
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
