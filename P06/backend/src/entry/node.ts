// Docker container entry: the shared Hono app on Node.js.
import { serve } from '@hono/node-server';
import { createApp } from '../app';
import { createFirestoreMetricsStore } from '../firestore-metrics';

const port = Number(process.env.PORT ?? 8080);
const projectId = process.env.FIRESTORE_PROJECT_ID;
const metricsStore = projectId ? createFirestoreMetricsStore(projectId, process.env.FIRESTORE_DATABASE_ID) : undefined;

const server = serve({ fetch: createApp('docker', metricsStore).fetch, port, hostname: '0.0.0.0' }, (info) => {
	console.log(`backend-docker listening on http://${info.address}:${info.port}`);
});

// Cloud Run sends SIGTERM before it stops the container.
process.on('SIGTERM', () => server.close(() => process.exit(0)));
