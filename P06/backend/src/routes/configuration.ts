import { Hono } from 'hono';
import { notImplemented } from '../problem';

export const configuration = new Hono();

// GET /configurations (listConfigurations)
// TODO: return ConfigurationOption[] with the preset configurations and their search capabilities.
configuration.get('/configurations', notImplemented('listConfigurations'));

// GET /algorithms (listAlgorithms)
// TODO: return Algorithm[] with the supported conventional algorithms and their level ranges.
configuration.get('/algorithms', notImplemented('listAlgorithms'));

// GET /configuration (getConfiguration)
// TODO: return the active CompressionConfig.
configuration.get('/configuration', notImplemented('getConfiguration'));

// PUT /configuration (reconfigure)
// TODO: read RequestBody<'reconfigure'> (CompressionConfig), re-encode all data,
//       return ReconfigureResult. 400 = malformed, 422 = unsupported combination.
configuration.put('/configuration', notImplemented('reconfigure'));
