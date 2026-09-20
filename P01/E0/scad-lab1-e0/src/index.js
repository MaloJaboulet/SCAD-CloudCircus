/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

export default {
	async fetch(request) {
		const start = Date.now();
		const n = 300_000;
		const targetMs = 2500;

		const primeCount = countPrimesBelow(n);

		const remaining = targetMs - (Date.now() - start);
		if (remaining > 0) {
			await sleep(remaining);
		}

		const totalMs = Date.now() - start;

		return new Response(
			JSON.stringify({
				message: "SCAD P01 cloud function",
				input_n: n,
				primes_found: primeCount,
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
