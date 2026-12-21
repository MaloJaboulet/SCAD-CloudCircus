import {Hono} from 'hono';
import {codecs} from './core/codecs';
import {NotImplementedError} from './core/codecs/codec';
import {createMetricsSink} from './core/metrics';
import {DatasetService, UnknownCodecError} from './core/service';
import type {Flavour, SearchQuery} from './core/types';
import {chooseFlavour} from './flavour-switch';

export interface AppConfig {
	flavour: Flavour;
	metricsUrl?: string;
	/** Container flavour only: base URL of the wasm flavour, enables the switch */
	wasmUrl?: string;
}

/** HTTP routes, shared by both flavours. Keep in sync with the OpenAPI spec. */
export function createApp(config: AppConfig): Hono {
	const service = new DatasetService(config.flavour, createMetricsSink(config.metricsUrl));
	const app = new Hono();
	const configurations = codecs.map(({id, description}) => {
		const configuration = id === 'none'
			? {mode: 'none' as const}
			: id === 'fm-index'
				? {mode: 'searchable' as const, searchable: {technique: 'fm-index' as const}}
				: {mode: 'conventional' as const, conventional: {algorithm: 'gzip' as const, level: Number(id.slice('gzip-'.length))}};
		const canSearchWithoutDecompression = id === 'none' || id === 'fm-index';
		return {
			label: description,
			configuration,
			supportsSubstringSearch: true,
			supportsRegexSearch: id !== 'fm-index',
			requiresDecompressionForSearch: !canSearchWithoutDecompression,
		};
	});
	const algorithms = [{name: 'gzip', minLevel: 1, maxLevel: 9, defaultLevel: 6}];

	if (config.flavour === 'container' && config.wasmUrl) {
		const wasmUrl = config.wasmUrl;
		app.use(async (c, next) => {
			if (chooseFlavour(c.req.raw) !== 'wasm') return next();
			const url = new URL(c.req.url);
			return fetch(new Request(wasmUrl + url.pathname + url.search, c.req.raw));
		});
	}

	// TODO: update the endpoints, once they are defined

	app.get('/health', (c) => c.json({status: 'ok', flavour: config.flavour}));

	app.get('/configurations', (c) => c.json(configurations));

	app.get('/algorithms', (c) => c.json(algorithms));

	app.get('/configs', (c) => c.json(codecs.map(({id, description}) => ({id, description}))));

	app.post('/datasets', async (c) => {
		const {text, codecId} = await c.req.json<{ text: string; codecId: string }>();
		return c.json(service.create(text, codecId), 201);
	});

	app.get('/datasets/:id', (c) => {
		const ds = service.get(c.req.param('id'));
		return ds ? c.json(ds) : c.json({error: 'dataset not found'}, 404);
	});

	app.delete('/datasets/:id', (c) => (service.delete(c.req.param('id')) ? c.body(null, 204) : c.json({error: 'dataset not found'}, 404)));

	app.post('/datasets/:id/search', async (c) => {
		const query = await c.req.json<SearchQuery>();
		const result = service.search(c.req.param('id'), {pattern: query.pattern, mode: query.mode ?? 'substring'});
		return result ? c.json(result) : c.json({error: 'dataset not found'}, 404);
	});

	app.onError((err, c) => {
		if (err instanceof UnknownCodecError) return c.json({error: `unknown codec: ${err.message}`}, 400);
		if (err instanceof NotImplementedError) return c.json({error: `not implemented: ${err.message}`}, 501);
		console.error(err);
		return c.json({error: 'internal error'}, 500);
	});

	return app;
}
