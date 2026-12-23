// WASM container entry: the shared Hono app on Spin, with the switch to the Docker backend.
import * as Kv from '@spinframework/spin-kv';
import * as Variables from '@spinframework/spin-variables';
import { createApp } from '../app';
import { createFirestoreRestMetricsStore } from '../firestore-rest-metrics';
import { gcpIdTokenProvider, handleWithDockerFallback, type ProxyState } from '../proxy';

const decoder = new TextDecoder();

function spinState(): ProxyState {
	const store = Kv.openDefault();
	return {
		get: (key) => {
			const value = store.get(key);
			return value ? decoder.decode(value) : null;
		},
		set: (key, value) => store.set(key, value),
		delete: (key) => store.delete(key),
	};
}

async function handle(req: Request): Promise<Response> {
	const state = spinState();
	const app = createApp('wasm', createFirestoreRestMetricsStore(
		Variables.get('firestore_project_id') ?? 'scad-p06', Variables.get('firestore_database_id') ?? 'scad-p06-db', Variables.get('firestore_access_token') ?? '',
	), undefined, state);
	const dockerUrl = Variables.get('docker_backend_url') ?? '';
	const auth = Variables.get('docker_auth') ?? 'none';

	return handleWithDockerFallback(req, (r) => app.fetch(r), {
		dockerUrl,
		state,
		getAuthToken: auth === 'gcp' && dockerUrl ? gcpIdTokenProvider(dockerUrl, state) : undefined,
	});
}

addEventListener('fetch', (event: FetchEvent) => {
	event.respondWith(handle(event.request));
});

// FetchEvent is the StarlingMonkey (Spin JS runtime) service-worker style event.
interface FetchEvent extends Event {
	readonly request: Request;
	respondWith(response: Response | Promise<Response>): void;
}
declare function addEventListener(type: 'fetch', listener: (event: FetchEvent) => void): void;
