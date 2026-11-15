const { fetchAzure } = require('./src/sources');

(async () => {
	const rows = await fetchAzure();
	console.log(`${rows.length} rows`);
	console.table(rows);
})();
