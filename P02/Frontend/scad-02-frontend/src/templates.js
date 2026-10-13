// HTML templates. No routing, no backend calls, no auth here.

export const esc = (s) =>
	String(s ?? "").replace(/[&<>"']/g, (c) =>
		({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));

export const page = (title, body, status = 200) =>
	new Response(
		`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/style.css">
</head><body>${body}</body></html>`,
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

export const formPage = (schema) =>
	page("Feedback", `
    <h1>How was your day?</h1>
    <nav><a href="/feedback">All feedback</a><a href="/analytics">Analytics</a></nav>
    <form method="POST" action="/">${schema.map(renderField).join("")}
    <button type="submit">Send feedback</button></form>`);

export const thanksPage = () =>
	page("Thanks", `<h1>Thank you!</h1><p>Feedback stored.</p><p><a href="/">Back</a></p>`, 201);

export const submitErrorPage = () =>
	page("Error", `<h1>Could not store feedback</h1><p>Please try again later.</p><p><a href="/">Back</a></p>`, 502);

export const loginPage = (target, error = "") =>
	page("Admin login", `<h1>Admin login</h1>
    ${error ? `<p class="error">${esc(error)}</p>` : ""}
    <form method="POST" action="${esc(target)}">
    <label for="username">Username</label>
    <input type="text" name="username" id="username" required autocomplete="username">
    <label for="password">Password</label>
    <input type="password" name="password" id="password" required autocomplete="current-password">
    <button type="submit">Log in</button></form>
    <p><a href="/">Back to form</a></p>`, error ? 401 : 200);

const toSeconds = (v) => {
	const d = new Date(v);
	return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 19).replace("T", " ");
};

const isoTime = (r) => toSeconds(r.createdAt);

export const feedbackPage = (rows) => {
	// Spalten aus den Antworten ableiten, in der Reihenfolge des ersten Auftretens
	const columns = [...new Set(rows.flatMap((r) => Object.keys(r.answers || {})))];
	const head = columns.map((c) => `<th>${esc(c)}</th>`).join("");
	const body = rows.map((r) =>
		`<tr><td>${esc(isoTime(r))}</td>${
			columns.map((c) => `<td>${esc((r.answers || {})[c])}</td>`).join("")}</tr>`).join("");
	return page("All feedback", `<h1>All feedback (${rows.length})</h1>
    <nav><a href="/">Form</a><a href="/analytics">Analytics</a></nav>
    <table><tr><th>Time (UTC)</th>${head}</tr>${body}</table>`);
};

export const analyticsPage = (a) => {
	const fr = a.feedbackFrequency || {};
	const table = (obj, keyHeader, valueHeader) =>
		`<table><tr><th>${esc(keyHeader)}</th><th>${esc(valueHeader)}</th></tr>${
			Object.entries(obj || {}).map(([k, v]) =>
				`<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>`;
	return page("Analytics", `<h1>Analytics</h1>
    <nav><a href="/">Form</a><a href="/feedback">All feedback</a></nav>
    <p><b>Total feedback:</b> ${esc(a.feedbackCount)}</p>
    <p><b>Average words per feedback:</b> ${esc(a.averageWordsPerFeedback)}</p>
    <p><b>Average characters per feedback:</b> ${esc(a.averageMessageCharacters)}</p>
    <p><b>Average rating:</b> ${esc(a.averageRating)}</p>
    <p><b>Average per day:</b> ${esc(fr.averagePerDay)}</p>
    <p><b>First / last feedback:</b> ${esc(toSeconds(fr.firstFeedbackAt))} / ${esc(toSeconds(fr.lastFeedbackAt))}</p>
	<h2>Per day</h2>${table(fr.perDay, "Date", "Feedback Count")}
	<h2>Ratings</h2>${table(a.ratingDistribution, "Rating", "Feedback Count")}
	<h2>Feelings</h2>${table(a.categoryDistribution, "Feeling", "Feedback Count")}`);
};
