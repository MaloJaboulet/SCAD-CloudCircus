const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const DB_PATH = path.join('/data', 'pricing.db');

function initDb() {
	const db = new DatabaseSync(DB_PATH);
	db.exec('PRAGMA journal_mode = WAL');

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

	db.close();
}

function getDb() {
	const db = new DatabaseSync(DB_PATH);
	db.exec('PRAGMA journal_mode = WAL');
	db.exec('PRAGMA synchronous = NORMAL');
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

	db.exec('BEGIN');
	let inserted = 0;
	try {
		for (const entry of entries) {
			const info = statement.run(entry);
			if (info.changes === 1) {
				inserted++;
			}
		}
		db.exec('COMMIT');
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}

	db.close();
	return inserted;
}

module.exports = { initDb, insertPricing, insertPricingBatch };
