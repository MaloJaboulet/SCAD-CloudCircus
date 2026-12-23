// Docker container entry: the shared Hono app on Node.js.
import { serve } from '@hono/node-server';
import { createApp } from '../app';
import { createFirestoreMetricsStore } from '../firestore-metrics';
import { createNodeCompressor } from '../node-compression';

const port = Number(process.env.PORT ?? 8080);
const projectId = process.env.FIRESTORE_PROJECT_ID ?? 'scad-p06';
const databaseId = process.env.FIRESTORE_DATABASE_ID ?? 'scad-p06-db';
const metricsStore = createFirestoreMetricsStore(projectId, databaseId);

const server = serve({ fetch: createApp('docker', metricsStore, createNodeCompressor).fetch, port, hostname: '0.0.0.0' }, (info) => {
	console.log(`backend-docker listening on http://${info.address}:${info.port}`);
});

// Without Google credentials, the Firestore client also throws outside of our try/catch. Do not stop the server for that.
process.on('unhandledRejection', (err) => console.error(err));

// Cloud Run sends SIGTERM before it stops the container.
process.on('SIGTERM', () => server.close(() => process.exit(0)));
