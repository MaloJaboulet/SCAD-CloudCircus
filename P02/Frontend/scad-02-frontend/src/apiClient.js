export async function getSchema(env, ctx) {
	try {
		const cache = caches.default;
		const key = new Request(env.SCHEMA_URL);
		let res = await cache.match(key);
		if (!res) {
			res = await fetch(env.SCHEMA_URL, {headers: {"X-Internal-Key": env.INTERNAL_KEY}});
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
	const res = await fetch(env.SUBMIT_URL, {
		method: "POST",
		headers: {"content-type": "application/json"},
		body: JSON.stringify({answers: data}),
	});
	const out = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(out.error || `backend returned HTTP ${res.status}`);
	return out;
}

export async function listFeedback(env) {
	const res = await fetch(env.LIST_FEEDBACK_URL, {headers: {"X-Password": env.LIST_PASSWORD}});
	if (!res.ok) throw new Error(`list backend returned HTTP ${res.status}`);
	const data = await res.json();
	return data.items ?? [];
}

export async function getAnalytics(env) {
	const res = await fetch(env.ANALYTICS_URL, {
		headers: {"X-API-Key": env.ANALYTICS_API_KEY},
	});
	if (!res.ok) throw new Error(`analytics backend returned HTTP ${res.status}`);
	return res.json();
}
