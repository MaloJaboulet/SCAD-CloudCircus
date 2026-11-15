const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join('/data', 'pricing.db');

function getAllPricing() {
	const db = new Database(DB_PATH, { readonly: true });
	const statement = db.prepare(`
		SELECT * FROM gpu_pricing ORDER BY timestamp DESC
	`);
	const rows = statement.all();
	db.close();
	return rows;
}

module.exports = { getAllPricing };
