import { fetchAzure, fetchComputeprices, fetchGcp } from './sources.js';

const sources = [
	{ name: 'azure', fetch: fetchAzure },
	{ name: 'gcp', fetch: fetchGcp },
	{ name: 'computeprices', fetch: fetchComputeprices }
];

let failed = 0;

for (const source of sources) {
	// A broken source must not stop the others.
	try {
		const rows = await source.fetch();
		for (const row of rows) {
			// TODO: change as soon as the backend is ready
			// insertPricing(row);
		}
		console.log(`${source.name}: ${rows.length} entries handed to the backend`);
	} catch (err) {
		failed++;
		console.error(`${source.name}: failed -`, err);
	}
}

// Non-zero exit code if every source failed, so that the scheduler marks the run as failed.
if (failed === sources.length) process.exit(1);
