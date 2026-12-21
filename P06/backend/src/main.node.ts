// Entry point: container flavour (Node, Cloud Run)
import { serve } from '@hono/node-server';
import { createApp } from './app';

const port = Number(process.env.PORT ?? 8080);
const app = createApp({
	flavour: 'container',
	apiKey: process.env.API_KEY,
	metricsUrl: process.env.METRICS_URL,
	wasmUrl: process.env.WASM_URL,
});

serve({ fetch: app.fetch, port }, () => console.log(`backend (container) listening on :${port}`));
