const { fetchGcp } = require('./src/sources');

(async () => {
	const rows = await fetchGcp();
	console.log(`${rows.length} rows`);
	console.table(rows);
})();
