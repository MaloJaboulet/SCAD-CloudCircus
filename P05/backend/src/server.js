const express = require('express');
const { getAllPricing, initDb, insertPricing } = require('./db');
const e = require('express');
const app = express();
const port = 3000;

app.use(express.json());

app.get('/health', (req, res) => {
	res.send('Health check: OK');
});

app.get('/pricing', (req, res) => {
	const pricing = getAllPricing();
	res.json(pricing);
});

app.post('/pricing', express.json(), (req, res) => {
	const entry = {
		provider: req.body.provider,
		instance_type: req.body.instance_type,
		gpu_ram: req.body.gpu_ram,
		price_usd_h: req.body.price_usd_h,
		source_url: req.body.source_url,
		timestamp: req.body.timestamp
	};

	const info = insertPricing(entry);

	if (info.changes === 0) {
		res.status(409).json({ message: 'Entry already exists' });

	} else if (info.changes === 1) {
		res.status(201).json({ message: 'Entry inserted successfully' });

	} else {
		res.status(500).json({ message: 'Unexpected error occurred' });
	}
});

app.listen(port, () => {
	initDb();
	console.log(`Server is running at http://localhost:${port}`);
});
