export class NotImplementedError extends Error {}

// TODO: load this from the backend (GET env.SCHEMA_URL, edge-cached for 5 min)
// once a schema function exists. Until then the form is hardcoded here.
const SCHEMA = [
	{name: "name", label: "Name", type: "text", required: false},
	{name: "category", label: "Category", type: "choice", options: ["Bug", "Idea", "Other"], required: true},
	{name: "rating", label: "Rating", type: "choice", options: ["1", "2", "3", "4", "5"], required: true},
	{name: "message", label: "Message", type: "textarea", required: true},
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

// TODO: implement an analytics function in the backend, then fetch env.ANALYTICS_URL here.
export async function getAnalytics(env) {
	throw new NotImplementedError("Analytics is not implemented yet.");
}
