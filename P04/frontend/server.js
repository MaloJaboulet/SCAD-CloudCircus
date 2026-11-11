// RouteSafe frontend server
// - serves the static page from ./public (index.html, style.css, js/*.js)
// - POST /api/analyze: uploads the GPX file to the bucket and starts the workflow
// - GET  /api/status?id=...: forwards the status request to the workflow
// The bucket secret stays on the server (environment variables), never in the browser.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AwsClient } from "aws4fetch";

const PORT = Number(process.env.PORT || 8080);
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const WORKFLOW_URL = "https://workflow-engine.jaboumal.workers.dev";
const BUCKET_ENDPOINT = (process.env.BUCKET_ENDPOINT || "").replace(/\/+$/, "");
const BUCKET_NAME = process.env.BUCKET_NAME || "";

const bucket = new AwsClient({
	accessKeyId: process.env.BUCKET_ACCESS_KEY_ID || "",
	secretAccessKey: process.env.BUCKET_SECRET_ACCESS_KEY || "",
	service: "s3",
	region: "auto",
});

// Static files are served from ./public
const PUBLIC_DIR = fileURLToPath(new URL("./public/", import.meta.url));
const CONTENT_TYPES = {
	".html": "text/html; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
};

async function serveStatic(res, pathname) {
	const file = path.join(PUBLIC_DIR, pathname === "/" ? "index.html" : path.normalize(pathname));
	const type = CONTENT_TYPES[path.extname(file)];
	if (!file.startsWith(PUBLIC_DIR) || !type) return sendJson(res, 404, { error: "Not found" });
	try {
		const content = await readFile(file);
		res.writeHead(200, { "content-type": type });
		res.end(content);
	} catch {
		sendJson(res, 404, { error: "Not found" });
	}
}

function sendJson(res, status, body) {
	res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
	res.end(JSON.stringify(body));
}

// Reads the request body, aborts if it is larger than MAX_FILE_BYTES
async function readBody(req) {
	const chunks = [];
	let size = 0;
	for await (const chunk of req) {
		size += chunk.length;
		if (size > MAX_FILE_BYTES) throw new Error("too large");
		chunks.push(chunk);
	}
	return Buffer.concat(chunks);
}

async function handleAnalyze(req, res, url) {
	const startTime = url.searchParams.get("startTime");
	const paceKmh = Number(url.searchParams.get("paceKmh"));
	const limitAwareness = url.searchParams.get("limitAwareness") === "true";
	if (!startTime || !(paceKmh > 0)) {
		return sendJson(res, 400, { error: "startTime and paceKmh are required." });
	}
	if (Number(req.headers["content-length"]) > MAX_FILE_BYTES) {
		return sendJson(res, 413, { error: "The file is too large (max 50 MB)." });
	}

	let file;
	try {
		file = await readBody(req);
	} catch {
		return sendJson(res, 413, { error: "The file is too large (max 50 MB)." });
	}
	if (file.length === 0) return sendJson(res, 400, { error: "The file is empty." });

	// 1. Upload to the bucket
	const key = randomUUID() + ".gpx";
	const upload = await bucket.fetch(`${BUCKET_ENDPOINT}/${BUCKET_NAME}/${key}`, {
		method: "PUT",
		headers: { "content-type": "application/gpx+xml" },
		body: file,
	});
	if (!upload.ok) {
		console.error("Bucket upload failed", upload.status, await upload.text());
		return sendJson(res, 502, { error: "Upload to storage failed." });
	}

	// 2. Start the workflow
	const start = await fetch(`${WORKFLOW_URL}/start`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ key, startTime, paceKmh, limitAwareness }),
	});
	if (!start.ok) {
		console.error("Workflow start failed", start.status, await start.text());
		return sendJson(res, 502, { error: "The workflow could not be started." });
	}
	const { id } = await start.json();
	sendJson(res, 200, { id, key });
}

async function handleStatus(res, url) {
	const id = url.searchParams.get("id");
	if (!id) return sendJson(res, 400, { error: "id is required." });
	const status = await fetch(`${WORKFLOW_URL}/status?id=${encodeURIComponent(id)}`);
	if (!status.ok) return sendJson(res, 502, { error: "Workflow status not available." });
	sendJson(res, 200, await status.json());
}

createServer(async (req, res) => {
	const url = new URL(req.url, "http://localhost");
	try {
		if (req.method === "POST" && url.pathname === "/api/analyze") return await handleAnalyze(req, res, url);
		if (req.method === "GET" && url.pathname === "/api/status") return await handleStatus(res, url);

		if (req.method === "GET") return await serveStatic(res, url.pathname);
		sendJson(res, 404, { error: "Not found" });
	} catch (err) {
		console.error(err);
		sendJson(res, 500, { error: "Internal server error" });
	}
}).listen(PORT, () => console.log(`RouteSafe frontend on http://localhost:${PORT}`));

// In Docker, node runs as PID 1 and ignores Ctrl+C / docker stop unless we handle the signals
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));
