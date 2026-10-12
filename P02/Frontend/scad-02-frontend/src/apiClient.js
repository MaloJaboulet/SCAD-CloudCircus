export class NotImplementedError extends Error {}

// TODO: load this from the backend (GET env.SCHEMA_URL, edge-cached for 5 min)
// once a schema function exists. Until then the form is hardcoded here.
const SCHEMA = [
	{name: "name", label: "Name", type: "text", required: true},
	{name: "feeling", label: "Feeling", type: "choice", options: ["Great", "Good", "Neutral", "Could be better", "Not good"], required: true},
	{name: "rating", label: "Rating (1: worst day, 10: best day)", type: "choice", options: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"], required: true},
	{name: "question", label: "What would make your day better?", type: "textarea", required: true},
	// todo make this a choice {name: "message", label: "Message", type: "textarea", required: true},
];

export async function getSchema() {
	return SCHEMA;
}

export async function submitFeedback(data, env) {
	const res = await fetch(env.SUBMIT_URL, {
		method: "POST",
		headers: {"content-type": "application/json", "X-Internal-Key": env.INTERNAL_KEY},
		body: JSON.stringify(data),
	});
	const out = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(out.error || `backend returned HTTP ${res.status}`);
	return out;
}

// TODO: implement a list function in the backend, then fetch env.LIST_URL here.
// The backend returns createdAt as epoch millis; the frontend table expects createdAtIso.
export async function listFeedback(env) {
	throw new NotImplementedError("Feedback list is not implemented yet.");
}

export async function getAnalytics(env) {
	const res = await fetch(env.ANALYTICS_URL, {
		headers: {"X-Internal-Key": env.INTERNAL_KEY},
	});
	if (!res.ok) throw new Error(`analytics backend returned HTTP ${res.status}`);
	return res.json();
}
