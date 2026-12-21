// Switch from the WASM container to the Docker container.
//
// The WASM container is the only backend behind API Gateway. For every request it decides:
//   - Docker known to be ready  -> forward the request to Docker
//   - Docker not (yet) ready    -> answer with the local Hono app
//
// A Spin component instance lives for one request only, so "Docker is ready" is kept in a
// small key-value store (Spin KV) instead of in memory. This file does not import any Spin
// module: the Spin entry passes the store, the Docker URL and the auth token function in.

/** Minimal string key-value store (backed by Spin KV in production). */
export interface ProxyState {
	get(key: string): string | null;
	set(key: string, value: string): void;
	delete(key: string): void;
}

export interface ProxyOptions {
	/** Base URL of the Docker backend, e.g. https://backend-docker-xyz.a.run.app. Empty = never forward. */
	dockerUrl: string;
	state: ProxyState;
	/** Returns a bearer token for the Docker backend, or null to send none. */
	getAuthToken?: () => Promise<string | null>;
	/** How long a successful health check or forward counts as "ready". */
	readyTtlMs?: number;
	/** Minimum time between two health checks while Docker is not ready. */
	recheckIntervalMs?: number;
	/** Timeout of one health check. Kept short so waiting requests are not slowed down much. */
	healthTimeoutMs?: number;
	/** Timeout of one forwarded request. */
	forwardTimeoutMs?: number;
}

type Handler = (req: Request) => Response | Promise<Response>;

const READY_UNTIL = 'docker:ready-until';
const NEXT_CHECK = 'docker:next-check';

/** Cloud Run answers with these when the container is not available (yet). */
const UNAVAILABLE = new Set([502, 503, 504]);

/** Headers that must not be copied to the forwarded request. */
const HOP_BY_HOP = ['host', 'connection', 'keep-alive', 'transfer-encoding', 'te', 'upgrade', 'content-length'];

export async function handleWithDockerFallback(req: Request, local: Handler, opts: ProxyOptions): Promise<Response> {
	if (!opts.dockerUrl) return local(req);

	const now = Date.now();
	let ready = Number(opts.state.get(READY_UNTIL) ?? 0) > now;

	if (!ready && Number(opts.state.get(NEXT_CHECK) ?? 0) <= now) {
		opts.state.set(NEXT_CHECK, String(now + (opts.recheckIntervalMs ?? 2_000)));
		// This request also wakes the Docker service on Cloud Run if it is scaled to zero.
		ready = await isDockerHealthy(opts);
		if (ready) {
			markReady(opts);
			console.log(`[proxy] Docker backend is ready, switching to ${opts.dockerUrl}`);
		}
	}

	// Read the body once, so the request can still be answered locally if forwarding fails.
	const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer();

	if (ready) {
		try {
			const res = await forward(req, body, opts);
			if (!UNAVAILABLE.has(res.status)) {
				markReady(opts);
				return res;
			}
			console.warn(`[proxy] Docker backend answered ${res.status}, answering locally`);
		} catch (err) {
			console.warn(`[proxy] Forwarding failed, answering locally: ${String(err)}`);
		}
		opts.state.delete(READY_UNTIL);
	}

	return local(new Request(req.url, { method: req.method, headers: req.headers, body }));
}

function markReady(opts: ProxyOptions) {
	opts.state.set(READY_UNTIL, String(Date.now() + (opts.readyTtlMs ?? 30_000)));
}

async function isDockerHealthy(opts: ProxyOptions): Promise<boolean> {
	try {
		const headers = await authHeaders(opts);
		const res = await withTimeout(fetch(joinUrl(opts.dockerUrl, '/health'), { headers }), opts.healthTimeoutMs ?? 500);
		if (!res.ok) return false;
		const health = (await res.json()) as { status?: string };
		return health.status === 'UP';
	} catch {
		return false;
	}
}

async function forward(req: Request, body: ArrayBuffer | undefined, opts: ProxyOptions): Promise<Response> {
	const url = new URL(req.url);
	const headers = new Headers(req.headers);
	for (const h of HOP_BY_HOP) headers.delete(h);
	headers.set('X-Forwarded-Host', url.host);
	for (const [k, v] of Object.entries(await authHeaders(opts))) headers.set(k, v);

	const target = joinUrl(opts.dockerUrl, url.pathname + url.search);
	return withTimeout(fetch(target, { method: req.method, headers, body }), opts.forwardTimeoutMs ?? 30_000);
}

async function authHeaders(opts: ProxyOptions): Promise<Record<string, string>> {
	const token = opts.getAuthToken ? await opts.getAuthToken() : null;
	return token ? { Authorization: `Bearer ${token}` } : {};
}

function joinUrl(base: string, path: string) {
	return base.replace(/\/+$/, '') + path;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const timer = setTimeout(() => reject(new Error(`timeout after ${ms} ms`)), ms);
		promise.then(
			(v) => {
				clearTimeout(timer);
				resolve(v);
			},
			(e) => {
				clearTimeout(timer);
				reject(e);
			},
		);
	});
}

/**
 * Gets a Google-signed ID token for the Docker service from the Cloud Run metadata server,
 * so the Docker service can stay private (--no-allow-unauthenticated). Cached in the state
 * store for 50 minutes (tokens are valid for 60).
 */
export function gcpIdTokenProvider(audience: string, state: ProxyState): () => Promise<string | null> {
	return async () => {
		const cached = state.get('docker:id-token');
		const expires = Number(state.get('docker:id-token-expires') ?? 0);
		if (cached && expires > Date.now()) return cached;

		const url =
			'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity' +
			`?audience=${encodeURIComponent(audience)}`;
		const res = await fetch(url, { headers: { 'Metadata-Flavor': 'Google' } });
		if (!res.ok) throw new Error(`metadata server answered ${res.status}`);
		const token = (await res.text()).trim();

		state.set('docker:id-token', token);
		state.set('docker:id-token-expires', String(Date.now() + 50 * 60_000));
		return token;
	};
}
