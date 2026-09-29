/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

import moment from 'moment-timezone/builds/moment-timezone-with-data';

export default {

	async fetch(request) {
		const start = Date.now();
		const n = 300_000;

		const primeCount = countPrimesBelow(n);

		const bernTime = moment.tz('Europe/Paris');
		const newYorkTime = bernTime.clone().tz('America/New_York');
		const formattedDate = bernTime.format('MMMM Do YYYY, h:mm:ss a z');
		const formattedDateNewYork = newYorkTime.format('MMMM Do YYYY, h:mm:ss a z');

		const express = require('express');
		const app = express();

		app.get('/', (req, res) => {
			res.send('Hello World!');
		});

		await sleep(2000);

		const totalMs = Date.now() - start;

		return new Response(
			JSON.stringify({
				message: "SCAD P01 cloud function",
				input_n: n,
				primes_found: primeCount,
				formatted_date: formattedDate,
				formatted_date_new_york: formattedDateNewYork,
				server_duration_ms: totalMs,
				timestamp: new Date().toISOString(),
			}),
			{
				headers: { "content-type": "application/json" },
			}
		);
	},
};

function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function countPrimesBelow(n) {
	if (n < 2) return 0;
	const primes = [];
	for (let i = 2; i <= n; i++) {
		let isPrime = true;
		for (let j = 2; j * j <= i; j++) {
			if (i % j === 0) {
				isPrime = false;
				break;
			}
		}
		if (isPrime) primes.push(i);
	}
	return primes.length;
}
