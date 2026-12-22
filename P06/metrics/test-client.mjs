// Edit these values before running the client. Use undefined to omit a parameter.
const operation = 'search'; // 'ingest', 'search', 'count', 'reconfigure'
const mode = undefined; // 'none', 'conventional', 'searchable', 'computable'
const groupBy = 'none'; // 'none', 'operation', 'mode', 'algorithm'
const from = new Date('2026-01-01').toISOString(); // Inclusive RFC 3339 timestamp, e.g. '2026-01-01T00:00:00+01:00'
const to = new Date('2027-01-01').toISOString(); // Exclusive RFC 3339 timestamp, e.g. '2027-01-01T00:00:00+01:00'

try {
	const base = process.env.METRICS_URL || 'http://127.0.0.1:8081';
	const url = new URL('/metrics', base);
	for (const [name, value] of Object.entries({ operation, mode, groupBy, from, to })) {
		if (value !== undefined) {
			url.searchParams.set(name, value);
		}
	}

	const response = await fetch(url, {
		headers: { 'X-API-Key': 'secret' },
		redirect: 'error',
		signal: AbortSignal.timeout(15000),
	});

	if (!response.ok) {
		throw new Error(`HTTP ${response.status}: ${await response.text()}`);
	}

	const metrics = await response.json();
	if (!Array.isArray(metrics?.groups)) {
		throw new Error('Expected the metrics response to contain a groups array');
	}
	console.log(JSON.stringify(metrics, null, 2));
} catch (error) {
	console.error(`Metrics request failed: ${error.message}`);
	process.exitCode = 1;
}
