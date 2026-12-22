import { Hono } from 'hono';
import { notImplemented } from '../problem';
import type { Algorithm, ConfigurationOption } from '../types';

export const configuration = new Hono();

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



// GET /configurations (listConfigurations)
configuration.get('/configurations',
	(context) => context.json<ConfigurationOption[]>(configurationOptions));

// GET /algorithms (listAlgorithms)
configuration.get('/algorithms', (context) => context.json<Algorithm[]>(algorithms));

// GET /configuration (getConfiguration)
// TODO: return the active CompressionConfig.
configuration.get('/configuration', notImplemented('getConfiguration'));

// PUT /configuration (reconfigure)
// TODO: read RequestBody<'reconfigure'> (CompressionConfig), re-encode all data,
//       return ReconfigureResult. 400 = malformed, 422 = unsupported combination.
configuration.put('/configuration', notImplemented('reconfigure'));
