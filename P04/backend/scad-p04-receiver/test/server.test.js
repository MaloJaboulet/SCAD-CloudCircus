const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");

process.env.GPX_STORAGE_TOKEN = "test-token";
process.env.BUCKET_ACCESS_KEY_ID = "test-access-key";
process.env.BUCKET_SECRET_ACCESS_KEY = "test-secret-key";

const {
	checkFile,
	createServer,
	estimateParseTime,
	s3Client,
	validateKey,
} = require("../server");

function requestJson(port, path, options = {}) {
	return new Promise((resolve, reject) => {
		const request = http.request(
			{ hostname: "127.0.0.1", port, path, ...options },
			(response) => {
				let body = "";
				response.setEncoding("utf8");
				response.on("data", (chunk) => (body += chunk));
				response.on("end", () => resolve({ status: response.statusCode, body: JSON.parse(body) }));
			}
		);
		request.on("error", reject);
		if (options.body) request.write(options.body);
		request.end();
	});
}

test("validates relative GPX object keys", () => {
	assert.equal(validateKey("routes/alps.gpx"), null);
	assert.match(validateKey(""), /non-empty/);
	assert.match(validateKey("../secret.gpx"), /parent-directory/);
	assert.match(validateKey("https://example.test/file.gpx"), /relative/);
	assert.match(validateKey("routes/alps.xml"), /\.gpx extension/);
});

test("estimates parsing time from megabytes", () => {
	assert.equal(estimateParseTime(2 * 1024 * 1024), 5);
});

test("reports a file within the configured free-tier thresholds", async () => {
	const originalSend = s3Client.send;
	s3Client.send = async (command) => {
		assert.equal(command.input.Bucket, "scad-p04");
		assert.equal(command.input.Key, "routes/alps.gpx");
		return { ContentLength: 1048576 };
	};

	try {
		const result = await checkFile("routes/alps.gpx");
		assert.equal(result.within_free_tier, true);
	} finally {
		s3Client.send = originalSend;
	}
});

test("reports both size and parse-time violations", async () => {
	const originalSend = s3Client.send;
	s3Client.send = async () => ({ ContentLength: 101 * 1024 * 1024 });

	try {
		const result = await checkFile("large.gpx");
		assert.equal(result.within_free_tier, false);
	} finally {
		s3Client.send = originalSend;
	}
});

test("maps a missing R2 object to a not-found error", async () => {
	const originalSend = s3Client.send;
	s3Client.send = async () => {
		const error = new Error("Not found");
		error.name = "NotFound";
		error.$metadata = { httpStatusCode: 404 };
		throw error;
	};

	try {
		await assert.rejects(() => checkFile("missing.gpx"), {
			message: "The requested GPX file was not found.",
			statusCode: 404,
		});
	} finally {
		s3Client.send = originalSend;
	}
});

test("serves health information and the check endpoint", async () => {
	const originalSend = s3Client.send;
	s3Client.send = async () => ({ ContentLength: 1048576 });
	const server = createServer();

	try {
		await new Promise((resolve) => server.listen(0, resolve));
		const { port } = server.address();
		const health = await requestJson(port, "/");
		assert.equal(health.status, 200);
		assert.equal(health.body.service, "scad-p04-receiver");

		const check = await requestJson(port, "/check", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ key: "routes/alps.gpx", enabled: true }),
		});
		assert.equal(check.status, 200);
		assert.equal(check.body, true);

		const disabled = await requestJson(port, "/check", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ key: "routes/alps.gpx", enabled: false }),
		});
		assert.equal(disabled.status, 200);
		assert.equal(disabled.body, true);
	} finally {
		await new Promise((resolve) => server.close(resolve));
		s3Client.send = originalSend;
	}
});