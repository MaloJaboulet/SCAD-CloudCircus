// Docker container entry: the shared Hono app on Node.js.
import { serve } from '@hono/node-server';
import { createApp } from '../app';

const port = Number(process.env.PORT ?? 8080);

const server = serve({ fetch: createApp('docker').fetch, port, hostname: '0.0.0.0' }, (info) => {
	console.log(`backend-docker listening on http://${info.address}:${info.port}`);
});

// Cloud Run sends SIGTERM before it stops the container.
process.on('SIGTERM', () => server.close(() => process.exit(0)));
