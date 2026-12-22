import { Hono } from 'hono';
import { problem } from './problem';
import { StorageService } from './util/storageservice';
import { createConfigurationRoutes } from './routes/configuration';
import { cost } from './routes/cost';
import { createDataRoutes } from './routes/data';
import { metrics } from './routes/metrics';
import { system } from './routes/system';

/** Which container answered the request. Sent back in the X-Served-By header. */
export type Runtime = 'wasm' | 'docker';

/**
 * Builds the Hono app shared by both containers.
 * The API key (X-API-Key) is checked by Google API Gateway, not here.
 */
export function createApp(runtime: Runtime) {
	const app = new Hono();
	const storage = new StorageService();

	app.use(async (c, next) => {
		await next();
		c.header('X-Served-By', runtime);
	});

	app.route('/', system);
	app.route('/', createConfigurationRoutes(storage));
	app.route('/', createDataRoutes(storage));
	app.route('/', cost);
	app.route('/', metrics);

	app.notFound((c) => problem(c, 404, 'Not Found', `No route for ${c.req.method} ${c.req.path}.`));
	app.onError((err, c) => {
		console.error(err);
		return problem(c, 500, 'Internal Server Error');
	});

	return app;
}
