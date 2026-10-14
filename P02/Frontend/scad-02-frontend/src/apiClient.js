const MAX_ATTEMPTS = 3;
const INITIAL_RETRY_DELAY_MS = 100;

function shouldRetry(response) {
	return response.status === 408 || response.status === 429 || response.status >= 500;
}

/**
 * Fetch a resource with up to three total attempts.
 * Network errors and transient HTTP responses (408, 429, and 5xx) are retried
 * with exponential backoff starting at 100 ms. Other responses are returned
 * immediately, and the final error or response is passed to the caller.
 */
export async function fetchWithRetry(url, options) {
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		try {
			const response = await fetch(url, options);
			if (attempt === MAX_ATTEMPTS || !shouldRetry(response)) return response;
		} catch (error) {
			if (attempt === MAX_ATTEMPTS) throw error;
		}
		await new Promise((resolve) => setTimeout(resolve, INITIAL_RETRY_DELAY_MS * 2 ** (attempt - 1)));
	}
}

export async function getSchema(env, ctx) {
	try {
		const cache = caches.default;
		const key = new Request(env.SCHEMA_URL);
		let res = await cache.match(key);
		if (!res) {
			res = await fetchWithRetry(env.SCHEMA_URL);
			if (!res.ok) throw new Error(`schema backend returned HTTP ${res.status}`);
			res = new Response(res.body, res);
			res.headers.set("Cache-Control", "public, max-age=300");
			ctx.waitUntil(cache.put(key, res.clone()));
		}
		const data = await res.json();
		const fields = Array.isArray(data) ? data : data.fields;
		if (!Array.isArray(fields)) throw new Error("schema has no fields array");
		return fields;
	} catch (e) {
		console.error(e);
	}
}

export async function submitFeedback(data, env) {
	const res = await fetchWithRetry(env.SUBMIT_URL, {
		method: "POST",
		headers: {"content-type": "application/json"},
		body: JSON.stringify({answers: data}),
	});
	const out = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(out.error || `backend returned HTTP ${res.status}`);
	return out;
}

export async function listFeedback(env) {
	const res = await fetchWithRetry(env.LIST_FEEDBACK_URL, {headers: {"X-Password": env.LIST_PASSWORD}});
	if (!res.ok) throw new Error(`list backend returned HTTP ${res.status}`);
	const data = await res.json();
	return data.items ?? [];
}

export async function getAnalytics(env) {
	const res = await fetchWithRetry(env.ANALYTICS_URL, {
		headers: {"X-API-Key": env.ANALYTICS_API_KEY},
	});
	if (!res.ok) throw new Error(`analytics backend returned HTTP ${res.status}`);
	return res.json();
}
