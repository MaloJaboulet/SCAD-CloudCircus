// Entry point: wasm flavour (Spin)
import { createApp } from './app';

// TODO: read METRICS_URL from Spin variables once the metrics service exists
const app = createApp({ flavour: 'wasm' });

addEventListener('fetch', (event) => {
	const e = event as FetchEvent;
	e.respondWith(app.fetch(e.request));
});

interface FetchEvent extends Event {
	request: Request;
	respondWith(response: Response | Promise<Response>): void;
}
