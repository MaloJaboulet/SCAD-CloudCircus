import {getSchema, submitFeedback, listFeedback, getAnalytics, NotImplementedError} from "./apiClient.js";

const esc = (s) =>
	String(s ?? "").replace(/[&<>"']/g, (c) =>
		({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));

const page = (title, body, status = 200) =>
	new Response(
		`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
body{font-family:system-ui,sans-serif;max-width:720px;margin:2rem auto;padding:0 1rem;line-height:1.5}
label{display:block;margin-top:1rem;font-weight:600}
input[type=text],textarea,select{width:100%;padding:.5rem;box-sizing:border-box}
button{margin-top:1.5rem;padding:.6rem 1.2rem}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:.4rem;text-align:left;vertical-align:top}
nav a{margin-right:1rem}
</style></head><body>${body}</body></html>`,
		{status, headers: {"content-type": "text/html; charset=utf-8"}});

function renderField(f) {
	const name = esc(f.name), req = f.required ? " required" : "";
	let input;
	if (f.type === "textarea") input = `<textarea name="${name}" id="${name}" rows="6"${req}></textarea>`;
	else if (f.type === "choice")
		input = `<select name="${name}" id="${name}"${req}><option value="">-- select --</option>${
			(f.options || []).map((o) => `<option>${esc(o)}</option>`).join("")}</select>`;
	else input = `<input type="text" name="${name}" id="${name}"${req}>`;
	return `<label for="${name}">${esc(f.label)}${f.required ? " *" : ""}</label>${input}`;
}

async function showForm() {
	const schema = await getSchema();
	return page("Feedback", `
    <h1>How was your day?</h1>
    <nav><a href="/feedback">All feedback</a><a href="/analytics">Analytics</a></nav>
    <form method="POST" action="/">${schema.map(renderField).join("")}
    <button type="submit">Send feedback</button></form>`);
}

async function handleSubmit(request, env) {
	const form = await request.formData();
	const data = {};
	for (const [k, v] of form.entries()) data[k] = String(v);
	try {
		const out = await submitFeedback(data, env);
		return page("Thanks", `<h1>Thank you!</h1><p>Feedback stored at ${esc(out.timestamp)}.</p><p><a href="/">Back</a></p>`, 201);
	} catch (e) {
		console.error(e);
		return page("Error", `<h1>Could not store feedback</h1><p>${esc(e.message)}</p><p><a href="/">Back</a></p>`, 502);
	}
}

async function showFeedback(env) {
	const rows = await listFeedback(env);
	const body = rows.map((r) => `<tr><td>${esc(r.createdAtIso)}</td><td>${esc(r.name)}</td>
    <td>${esc(r.category)}</td><td>${esc(r.rating)}</td><td>${esc(r.message)}</td></tr>`).join("");
	return page("All feedback", `<h1>All feedback (${rows.length})</h1><nav><a href="/">Form</a><a href="/analytics">Analytics</a></nav>
    <table><tr><th>Time (UTC)</th><th>Name</th><th>Category</th><th>Rating</th><th>Message</th></tr>${body}</table>`);
}

async function showAnalytics(env) {
	const a = await getAnalytics(env);
	const fr = a.feedbackFrequency || {};
	const table = (obj) => `<table>${Object.entries(obj || {}).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>`;
	return page("Analytics", `<h1>Analytics</h1><nav><a href="/">Form</a><a href="/feedback">All feedback</a></nav>
    <p><b>Total feedback:</b> ${esc(a.feedbackCount)}</p>
    <p><b>Average words per feedback:</b> ${esc(a.averageWordsPerFeedback)}</p>
    <p><b>Average characters per feedback:</b> ${esc(a.averageMessageCharacters)}</p>
    <p><b>Average rating:</b> ${esc(a.averageRating)}</p>
    <p><b>Average per day:</b> ${esc(fr.averagePerDay)}</p>
    <p><b>First / last feedback:</b> ${esc(fr.firstFeedbackAt)} / ${esc(fr.lastFeedbackAt)}</p>
    <h2>Per day</h2>${table(fr.perDay)}
    <h2>Ratings</h2>${table(a.ratingDistribution)}
    <h2>Categories</h2>${table(a.categoryDistribution)}`);
}

export default {
	async fetch(request, env) {
		const {pathname} = new URL(request.url);
		try {
			if (pathname === "/" && request.method === "GET") return await showForm();
			if (pathname === "/" && request.method === "POST") return await handleSubmit(request, env);
			// TODO: admin auth (HTTP Basic, ADMIN_PASSWORD secret) MUST be added here
			// before these two routes return real data.
			if (pathname === "/feedback") return await showFeedback(env);
			if (pathname === "/analytics") return await showAnalytics(env);
			return page("Not found", "<h1>404</h1>", 404);
		} catch (e) {
			if (e instanceof NotImplementedError)
				return page("Not implemented", `<h1>Not implemented yet</h1><p>${esc(e.message)}</p>`, 501);
			console.error(e);
			return page("Error", "<h1>Service temporarily unavailable</h1>", 503);
		}
	},
};

