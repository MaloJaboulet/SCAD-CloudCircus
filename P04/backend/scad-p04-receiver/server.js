const http = require("node:http");
const { HeadObjectCommand, S3Client } = require("@aws-sdk/client-s3");

const DEFAULT_PORT = 8080;
const MAX_FILE_BYTES = 100 * 1024 * 1024;
const CPU_LIMIT_MS = 10;
const BASE_PARSE_TIME_MS = 1;
const PARSE_TIME_PER_MB_MS = 2;
const MAX_REQUEST_BYTES = 16 * 1024;
const BUCKET_ENDPOINT =  process.env.BUCKET_ENDPOINT || "https://eb037e13f6220751c377f901494cd028.r2.cloudflarestorage.com";
const BUCKET_NAME = process.env.BUCKET_NAME || "scad-p04";
const BUCKET_ACCESS_KEY_ID = process.env.BUCKET_ACCESS_KEY_ID;
const BUCKET_SECRET_ACCESS_KEY = process.env.BUCKET_SECRET_ACCESS_KEY;
const s3Client = new S3Client({
	region: "auto",
	endpoint: BUCKET_ENDPOINT,
	credentials: {
		accessKeyId: BUCKET_ACCESS_KEY_ID,
		secretAccessKey: BUCKET_SECRET_ACCESS_KEY,
	},
});

function jsonResponse(response, status, body) {
	const payload = JSON.stringify(body);
	response.writeHead(status, {
		"content-type": "application/json; charset=utf-8",
		"content-length": Buffer.byteLength(payload),
	});
	response.end(payload);
}

function httpError(message, statusCode) {
	const error = message instanceof Error ? message : new Error(message);
	error.statusCode = statusCode;
	return error;
}

function estimateParseTime(fileSizeBytes) {
	const megabytes = fileSizeBytes / (1024 * 1024);
	return BASE_PARSE_TIME_MS + megabytes * PARSE_TIME_PER_MB_MS;
}

function validateKey(key) {
	if (typeof key !== "string" || key.trim() === "") {
		return "A non-empty R2 object key is required.";
	}

	const normalizedKey = key.trim();
	if (normalizedKey.startsWith("/") || normalizedKey.includes("://")) {
		return "The object key must be relative to the configured R2 storage URL.";
	}
	if (normalizedKey.split("/").some((part) => part === "..")) {
		return "The object key must not contain parent-directory segments.";
	}
	if (!normalizedKey.toLowerCase().endsWith(".gpx")) {
		return "The object key must have a .gpx extension.";
	}
	return null;
}

async function readObjectSize(key) {
	if (!BUCKET_ACCESS_KEY_ID || !BUCKET_SECRET_ACCESS_KEY) {
		throw httpError("R2 S3 credentials are not configured.", 500);
	}

	try {
		const result = await s3Client.send(
			new HeadObjectCommand({
				Bucket: BUCKET_NAME,
				Key: key.trim(),
			})
		);

		const contentLength = Number(result.ContentLength);
		if (!Number.isSafeInteger(contentLength) || contentLength < 0) {
			throw httpError("R2 did not return a valid object size.", 502);
		}

		return { fileSizeBytes: contentLength };
	} catch (error) {
		const statusCode = error.$metadata?.httpStatusCode;
		if (statusCode === 404 || error.name === "NotFound" || error.name === "NoSuchKey") {
			throw httpError("The requested GPX file was not found.", 404);
		}
		if (error.statusCode) {
			throw error;
		}
		throw httpError(
			`The R2 object metadata could not be retrieved${statusCode ? ` (upstream HTTP ${statusCode})` : ""}.`,
			502
		);
	}
}

async function readJsonBody(request) {
	let body = "";
	for await (const chunk of request) {
		body += chunk;
		if (Buffer.byteLength(body) > MAX_REQUEST_BYTES) {
			throw httpError("The request body is too large.", 413);
		}
	}

	try {
		return JSON.parse(body);
	} catch {
		throw httpError("The request body must be valid JSON.", 400);
	}
}

async function checkFile(key) {
	const object = await readObjectSize(key);
	const estimatedParseTimeMs = estimateParseTime(object.fileSizeBytes);
	const fileSizeExceedsLimit = object.fileSizeBytes > MAX_FILE_BYTES;
	const parseTimeExceedsLimit = estimatedParseTimeMs > CPU_LIMIT_MS;


	return !fileSizeExceedsLimit && !parseTimeExceedsLimit;
}

function createServer() {
	return http.createServer(async (request, response) => {
		if (request.method === "GET" && request.url === "/") {
			return jsonResponse(response, 200, {
				service: "scad-p04-receiver",
				usage: "POST /check with JSON body {\"key\":\"path/to/file.gpx\",\"enabled\":true}",
			});
		}

		if (request.method !== "POST" || request.url !== "/check") {
			return jsonResponse(response, 404, { error: "Use POST /check." });
		}

		try {
			const payload = await readJsonBody(request);
			if (!payload || typeof payload.enabled !== "boolean") {
				throw httpError('The "enabled" field must be a boolean.', 400);
			}
			const validationError = validateKey(payload.key);
			if (validationError) {
				throw httpError(validationError, 400);
			}

			const accepted = payload.enabled ? (await checkFile(payload.key)) : true;
			return jsonResponse(response, 200, accepted);
		} catch (error) {
			const statusCode = error.statusCode || 500;
			return jsonResponse(response, statusCode, { error: error.message || "Internal server error." });
		}
	});
}

if (require.main === module) {
	createServer().listen(DEFAULT_PORT, "0.0.0.0", () => {
		console.log(`Receiver listening on port ${DEFAULT_PORT}`);
	});
}

module.exports = {
	checkFile,
	createServer,
	estimateParseTime,
	s3Client,
	validateKey,
};
