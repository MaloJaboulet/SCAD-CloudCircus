const SERVICE_URL = "http://localhost:8080/check";

function printUsage() {
	console.error("Usage: node testClient.js <r2-file-key.gpx> [enabled]");
	console.error("Example: node testClient.js routes/alps.gpx true");
}

function parseEnabled(value) {
	if (value === undefined) return true;
	if (value === "true") return true;
	if (value === "false") return false;
	throw new Error('The enabled argument must be "true" or "false".');
}

async function main() {
	const fileKey = process.argv[2];
	if (!fileKey) {
		printUsage();
		process.exitCode = 1;
		return;
	}

	let enabled;
	try {
		enabled = parseEnabled(process.argv[3]);
	} catch (error) {
		console.error(error.message);
		printUsage();
		process.exitCode = 1;
		return;
	}

	try {
		const response = await fetch(SERVICE_URL, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ key: fileKey, enabled }),
		});
		const rawBody = await response.text();
		let body;
		try {
			body = JSON.parse(rawBody);
		} catch {
			body = rawBody;
		}

		console.log(`HTTP ${response.status}`);
		console.log(JSON.stringify(body, null, 2));
		if (!response.ok) process.exitCode = 1;
	} catch (error) {
		console.error(`Could not reach ${SERVICE_URL}: ${error.message}`);
		process.exitCode = 1;
	}
}

main();
