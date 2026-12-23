import { Hono } from 'hono';
import type { CompressorFactory } from './core/compression';
import type { MetricsStore } from './core/metrics';
import type { MetricEvent } from './types';
import { problem } from './problem';
import { StorageService } from './util/storageservice';
import { createConfigurationRoutes } from './routes/configuration';
import { createCostRoutes, type CostAssumptionsState } from './routes/cost';
import { createDataRoutes } from './routes/data';
import { metrics } from './routes/metrics';
import { createSystemRoutes } from './routes/system';

/** Which container answered the request. Sent back in the X-Served-By header. */
export type Runtime = 'wasm' | 'docker';

export type BackendEnv = {
	Variables: {
		runtime: Runtime;
		metricsStore: MetricsStore | undefined;
		writeMetrics: (event: MetricEvent) => Promise<boolean>;
	};
};

/**
 * Builds the Hono app shared by both containers.
 * The API key (X-API-Key) is checked by Google API Gateway, not here.
 * Without `createCompressor`, conventional compression is not available.
 */
export function createApp(
	runtime: Runtime,
	metricsStore?: MetricsStore,
	createCompressor?: CompressorFactory,
	costAssumptionsState?: CostAssumptionsState,
) {
	const app = new Hono<BackendEnv>();
	const storage = new StorageService(createCompressor);
	let searchDurationMs = 0;
	let searchCount = 0;
	const resetSearchTimings = () => {
		searchDurationMs = 0;
		searchCount = 0;
	};
	const getAverageSearchDurationMs = () => searchCount > 0 ? searchDurationMs / searchCount : undefined;
	const writeMetrics = async (event: MetricEvent): Promise<boolean> => {
		if (event.operation === 'search') {
			searchDurationMs += event.execution.durationMs;
			searchCount++;
		} else if (event.operation === 'ingest' || event.operation === 'reconfigure') {
			resetSearchTimings();
		}
		if (!metricsStore) return false;
		await metricsStore.write(event);
		return true;
	};

	app.use(async (c, next) => {
		c.set('runtime', runtime);
		c.set('metricsStore', metricsStore);
		c.set('writeMetrics', writeMetrics);
		await next();
		c.header('X-Served-By', runtime);
	});

	app.route('/', createSystemRoutes(storage));
	app.route('/', createConfigurationRoutes(storage));
	app.route('/', createDataRoutes(storage, resetSearchTimings));
	app.route('/', createCostRoutes(storage, getAverageSearchDurationMs, costAssumptionsState, metricsStore, runtime === 'wasm' ? 'wasm' : 'container'));
	app.route('/', metrics);

	app.notFound((c) => problem(c, 404, 'Not Found', `No route for ${c.req.method} ${c.req.path}.`));
	app.onError((err, c) => {
		console.error(err);
		return problem(c, 500, 'Internal Server Error');
	});

	return app;
}
