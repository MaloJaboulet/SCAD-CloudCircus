const express = require('express');
const { getAllPricing } = require('./db');
const app = express();
const port = 3000;

app.get('/health', (req, res) => {
	res.send('Health check: OK');
});

app.get('/pricing', (req, res) => {
	const pricing = getAllPricing();
	res.json(pricing);
});

app.listen(port, () => {
	console.log(`Server is running at http://localhost:${port}`);
});
