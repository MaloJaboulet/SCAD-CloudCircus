// Entry point: scrape every source once, store the rows via the db module and exit.
// The container is started on a schedule (e.g. an APPUiO CronJob).
const { initDb, insertPricingBatch } = require('./db');
const { fetchAzure, fetchGcp } = require('./sources');

const sources = [
	{ name: 'azure', fetch: fetchAzure },
	{ name: 'gcp', fetch: fetchGcp }
];

async function main() {
	initDb();
	let failed = 0;

	for (const source of sources) {
		// A broken source must not stop the others.
		try {
			const rows = await source.fetch();
			const inserted = insertPricingBatch(rows);
			console.log(`${source.name}: ${rows.length} scraped, ${inserted} new`);
		} catch (err) {
			failed++;
			console.error(`${source.name}: failed -`, err);
		}
	}

	// Non-zero exit code if every source failed, so that the scheduler marks the run as failed.
	if (failed === sources.length) process.exit(1);
}

main();
