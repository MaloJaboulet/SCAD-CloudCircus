import { Hono, type Context } from 'hono';
import { algorithms, codecFor, presets } from './core/codecs';
import { ApiError, badRequest, notImplemented } from './core/errors';
import { createMetricsClient } from './core/metrics';
import { StorageService } from './core/service';
import type {
	Algorithm,
	CompressionConfig,
	ConfigurationOption,
	CostAssumptions,
	CostEstimateRequest,
	Flavour,
	PatternQuery,
	SearchRequest,
} from './core/types';
import { chooseFlavour } from './flavour-switch';

export interface AppConfig {
	flavour: Flavour;
	version?: string;
	/** If set, every route except /health requires the X-API-Key header */
	apiKey?: string;
	metricsUrl?: string;
	/** Container flavour only: base URL of the wasm flavour, enables the switch */
	wasmUrl?: string;
}

/** HTTP routes of ../openapi.yaml, shared by both flavours. */
export function createApp(config: AppConfig): Hono {
	const metrics = createMetricsClient(config.metricsUrl, config.apiKey);
	const service = new StorageService(config.flavour, metrics.emit);
	const app = new Hono();

	app.use(async (c, next) => {
		if (!config.apiKey || c.req.path === '/health' || c.req.header('X-API-Key') === config.apiKey) return next();
		return problem(c, 401, 'Unauthorized', 'missing or invalid API key');
	});

	if (config.flavour === 'container' && config.wasmUrl) {
		const wasmUrl = config.wasmUrl;
		app.use(async (c, next) => {
			if (chooseFlavour(c.req.raw) !== 'wasm') return next();
			const url = new URL(c.req.url);
			const body = ['GET', 'HEAD'].includes(c.req.method) ? undefined : await c.req.arrayBuffer();
			return fetch(wasmUrl + url.pathname + url.search, { method: c.req.method, headers: c.req.raw.headers, body });
		});
	}

	// System
	app.get('/health', (c) => c.json({ status: 'UP', version: config.version, flavour: config.flavour }));
	app.get('/status', (c) => c.json(service.status()));

	// Configuration
	app.get('/configurations', (c) => c.json(presets.map(toOption)));
	app.get('/algorithms', (c) =>
		c.json(algorithms.map(({ name, minLevel, maxLevel, defaultLevel }): Algorithm => ({ name, minLevel, maxLevel, defaultLevel }))),
	);
	app.get('/configuration', (c) => c.json(service.configuration()));
	app.put('/configuration', async (c) => c.json(service.reconfigure(required(await c.req.json<CompressionConfig>(), 'mode'))));

	// Data
	app.post('/records', async (c) => {
		const { records } = await c.req.json<{ records: string[] }>();
		if (!Array.isArray(records) || records.length === 0 || records.some((r) => typeof r !== 'string')) {
			throw badRequest('records must be a non-empty array of strings');
		}
		return c.json(service.ingest(records), 201);
	});
	app.delete('/records', (c) => {
		service.clear();
		return c.body(null, 204);
	});
	app.post('/search', async (c) => c.json(service.search(required(await c.req.json<SearchRequest>(), 'pattern'))));
	app.post('/count', async (c) => c.json(service.count(required(await c.req.json<PatternQuery>(), 'pattern'))));

	// Cost
	app.get('/cost', (c) => {
		const days = c.req.query('storageDurationDays');
		const perDay = c.req.query('searchesPerDay');
		return c.json(
			service.cost({
				...(days && { storageDurationDays: Number(days) }),
				...(perDay && { searchesPerDay: Number(perDay) }),
			}),
		);
	});
	app.get('/cost/assumptions', (c) => c.json(service.getAssumptions()));
	app.put('/cost/assumptions', async (c) => c.json(service.setAssumptions(await c.req.json<CostAssumptions>())));
	app.post('/cost/estimate', async (c) => c.json(service.estimate(required(await c.req.json<CostEstimateRequest>(), 'configurations'))));

	// Metrics
	app.get('/metrics', async (c) => {
		if (!config.metricsUrl) throw notImplemented('metrics aggregation');
		try {
			return await metrics.aggregate(new URL(c.req.url).search);
		} catch {
			return problem(c, 502, 'Bad Gateway', 'metrics service unavailable');
		}
	});

	app.onError((err, c) => {
		if (err instanceof ApiError) return problem(c, err.status, err.title, err.message);
		if (err instanceof SyntaxError) return problem(c, 400, 'Bad Request', 'invalid JSON body');
		console.error(err);
		return problem(c, 500, 'Internal Server Error');
	});

	return app;
}

function toOption(configuration: CompressionConfig): ConfigurationOption {
	const codec = codecFor(configuration);
	return {
		label: codec.label,
		configuration,
		supportsSubstringSearch: true,
		supportsRegexSearch: codec.supportsRegexSearch,
		requiresDecompressionForSearch: codec.requiresDecompressionForSearch,
	};
}

/** Minimal validation: the required field must be present. */
function required<T extends object>(body: T, field: keyof T): T {
	if (body?.[field] === undefined || body[field] === '') throw badRequest(`${String(field)} is required`);
	return body;
}

/** RFC 7807 error response */
function problem(c: Context, status: number, title: string, detail?: string): Response {
	return c.newResponse(JSON.stringify({ title, status, detail }), status as 400, { 'content-type': 'application/problem+json' });
}
