import { Hono } from 'hono';
import type { BackendEnv } from '../app';
import { problem } from '../problem';
import { recordMetrics } from '../record-metrics';
import type { Algorithm, CompressionConfig, ConfigurationOption, RequestBody, ReconfigureResult } from '../types';
import type { StorageService } from '../util/storageservice';

type ReconfigureRequest = RequestBody<'reconfigure'>;

const configurationOptions: ConfigurationOption[] = [
	{
		label: 'Uncompressed',
		configuration: { mode: 'none' },
		supportsSubstringSearch: true,
		supportsRegexSearch: true,
		requiresDecompressionForSearch: false
	},
	{
		label: 'gzip level 6',
		configuration: { mode: 'conventional', conventional: { algorithm: 'gzip', level: 6 } },
		supportsSubstringSearch: true,
		supportsRegexSearch: true,
		requiresDecompressionForSearch: true
	},
	{
		label: 'zstd level 3',
		configuration: { mode: 'conventional', conventional: { algorithm: 'zstd', level: 3 } },
		supportsSubstringSearch: true,
		supportsRegexSearch: true,
		requiresDecompressionForSearch: true
	},
	{
		label: 'FM-index',
		configuration: { mode: 'searchable', searchable: { technique: 'fm-index' } },
		supportsSubstringSearch: true,
		supportsRegexSearch: false,
		requiresDecompressionForSearch: false
	}
];

const algorithms: Algorithm[] = [
	{ name: 'gzip', minLevel: 1, maxLevel: 9, defaultLevel: 6 },
	{ name: 'zstd', minLevel: 1, maxLevel: 22, defaultLevel: 3 },
];

export function createConfigurationRoutes(storage: StorageService) {
	const configuration = new Hono<BackendEnv>();

	// GET /configurations (listConfigurations)
	configuration.get('/configurations',
		(context) => context.json<ConfigurationOption[]>(configurationOptions));

	// GET /algorithms (listAlgorithms)
	configuration.get('/algorithms', (context) => context.json<Algorithm[]>(algorithms));

	// GET /configuration (getConfiguration)
	configuration.get('/configuration', (context) => context.json<CompressionConfig>(storage.getConfiguration()));

	// PUT /configuration (reconfigure)
	configuration.put('/configuration', async (context) => {
		let body: unknown;
		try {
			body = await context.req.json();
		} catch {
			return problem(context, 400, 'Bad Request', 'Request body must be valid JSON.');
		}

		if (!isCompressionConfig(body)) {
			return problem(context, 400, 'Bad Request', 'Request body must be a valid compression configuration.');
		}

		if (!isSupportedConfiguration(body)) {
			return problem(context, 422, 'Unprocessable Entity', 'The requested compression configuration is not supported.');
		}

		if (body.mode === 'conventional' && !storage.supportsConventional) {
			return problem(context, 422, 'Unprocessable Entity', 'Conventional compression is only available in the Docker backend.');
		}

		const request: ReconfigureRequest = body;
		const result = storage.reconfigure(request);
		await recordMetrics(context, storage, 'reconfigure', result.execution);
		return context.json<ReconfigureResult>(result);
	});

	return configuration;
}

export function isCompressionConfig(body: unknown): body is CompressionConfig {
	if (typeof body !== 'object' || body === null || !('mode' in body)) {
		return false;
	}

	const configuration = body as Record<string, unknown>;
	switch (configuration.mode) {
		case 'none':
			return !('conventional' in configuration) && !('searchable' in configuration);
		case 'conventional': {
			if ('searchable' in configuration || typeof configuration.conventional !== 'object' || configuration.conventional === null) {
				return false;
			}

			const conventional = configuration.conventional as Record<string, unknown>;
			return typeof conventional.algorithm === 'string'
				&& typeof conventional.level === 'number'
				&& Number.isInteger(conventional.level)
				&& conventional.level >= 0
				&& conventional.level <= 22;
		}
		case 'searchable':
		case 'computable': {
			if ('conventional' in configuration || typeof configuration.searchable !== 'object' || configuration.searchable === null) {
				return false;
			}

			const searchable = configuration.searchable as Record<string, unknown>;
			return searchable.technique === 'fm-index'
				|| searchable.technique === 'compressed-suffix-array'
				|| searchable.technique === 'other';
		}
		default:
			return false;
	}
}

export function isSupportedConfiguration(configuration: CompressionConfig): boolean {
	switch (configuration.mode) {
		case 'none':
			return true;
		case 'conventional': {
			const algorithm = algorithms.find(({ name }) => name === configuration.conventional?.algorithm);
			const level = configuration.conventional?.level;
			return algorithm !== undefined
				&& level !== undefined
				&& level >= algorithm.minLevel
				&& level <= algorithm.maxLevel;
		}
		case 'searchable':
			return configuration.searchable?.technique === 'fm-index';
		case 'computable':
			return false;
	}
}
