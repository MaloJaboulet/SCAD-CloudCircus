const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join('/data', 'pricing.db');

function initDb() {
	const db = new Database(DB_PATH);
	db.pragma('journal_mode = WAL');
	db.pragma('synchronous = NORMAL');

	db.exec(`
        CREATE TABLE IF NOT EXISTS gpu_pricing (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            provider TEXT NOT NULL,
            instance_type TEXT NOT NULL,
            gpu_ram REAL NOT NULL,
            price_usd_h REAL NOT NULL,
            source_url TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            UNIQUE(provider, instance_type, timestamp)
        )
    `);

	return db;
}

function getDb() {
	const db = new Database(DB_PATH);
	db.pragma('journal_mode = WAL');
	db.pragma('synchronous = NORMAL');
	return db;
}

function insertPricing(entry) {
	const db = getDb();

	const statement = db.prepare(`
		INSERT OR IGNORE INTO gpu_pricing (provider, instance_type, gpu_ram, price_usd_h, source_url, timestamp)
		VALUES (:provider, :instance_type, :gpu_ram, :price_usd_h, :source_url, :timestamp)
	`);
	const info = statement.run(entry);

	db.close();
	return info;
}

function insertPricingBatch(entries) {
	const db = getDb();
	const statement = db.prepare(`
		INSERT OR IGNORE INTO gpu_pricing (provider, instance_type, gpu_ram, price_usd_h, source_url, timestamp)
		VALUES (:provider, :instance_type, :gpu_ram, :price_usd_h, :source_url, :timestamp)
	`);

	const insertMany = db.transaction((entries) => {
		let inserted = 0;
		for (const entry of entries) {
			const info = statement.run(entry);
			if (info.changes === 1) {
				inserted++;
			}
		}
		return inserted;
	});

	const inserted = insertMany(entries);
	db.close();
	return inserted;
}

module.exports = { initDb, insertPricing, insertPricingBatch };
