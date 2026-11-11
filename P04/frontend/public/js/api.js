// Calls to our own server (see server.js), which uploads the file and talks to the workflow

export async function startAnalysis(file, startTime, paceKmh, limitAwareness) {
	const query = new URLSearchParams({ startTime, paceKmh, limitAwareness });
	const res = await fetch("/api/analyze?" + query, { method: "POST", body: file });
	const body = await res.json();
	if (!res.ok) throw new Error(body.error || "Upload failed.");
	return body.id;
}

export async function fetchStatus(id) {
	const res = await fetch("/api/status?id=" + encodeURIComponent(id));
	const body = await res.json();
	if (!res.ok) throw new Error(body.error || "Status request failed.");
	return body;
}
