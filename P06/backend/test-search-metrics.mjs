const baseUrl = process.argv[2] ?? 'http://localhost:8080';

try {
	const url = `${baseUrl.replace(/\/+$/, '')}/search`;
	const headers = { 'Content-Type': 'application/json' };
	if (process.env.API_KEY) headers['X-API-Key'] = process.env.API_KEY;

	const response = await fetch(url, {
		method: 'POST',
		headers,
		body: JSON.stringify({ pattern: 'out of memory', patternType: 'substring', limit: 10 }),
		signal: AbortSignal.timeout(30_000),
	});
	const body = await response.text();

	if (response.headers.get('X-Sample-Metric-Written') === 'true') {
		console.log(`Sample event written to Firestore. POST /search returned HTTP ${response.status}.`);
	} else {
		const servedBy = response.headers.get('X-Served-By');
		throw new Error(
			`POST /search returned HTTP ${response.status}${servedBy ? ` from ${servedBy}` : ''} without confirming the sample write.\n${body}`,
		);
	}
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
