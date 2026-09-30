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
		if (request.method !== 'POST') {
			return new Response('Use POST method', { status: 400 });
		}

		const start = Date.now();
		const payload = await request.json();
		const n = payload.itemCount;

		const primeCount = countPrimesBelow(n);
		await sleep(2000);

		const totalMs = Date.now() - start;

		return new Response(
			JSON.stringify({
				message: "E1: Input data size test",
				input_size: n,
				json_payload_bytes: JSON.stringify(payload).length,
				primes_found: primeCount,
				duration_ms: totalMs,
			}),
			{ headers: { "content-type": "application/json" } }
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