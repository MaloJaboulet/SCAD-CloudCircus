const FUNCTION_URL = "https://scad-lab1-e4.jaboumal.workers.dev/";
const RUNS = 100;

console.log(`Running ${RUNS} invocations of ${FUNCTION_URL}`);

async function invokeOnce() {
	const start = performance.now();
	const res = await fetch(FUNCTION_URL);
	await res.json();
	const end = performance.now();
	if (!res.ok) {
		throw new Error(`Request failed with status ${res.status}`);
	}
	return end - start; // ms
}

async function runSequential(n) {
	const times = [];
	for (let i = 0; i < n; i++) {
		times.push(await invokeOnce());
		console.log(`Invocation ${i + 1} of ${n} complete`);
		if (i % 10 === 0) {
			console.log(`Waiting for 30 seconds...`);
			await new Promise((resolve) => setTimeout(resolve, 30000));
		}
	}
	return times;
}

async function runConcurrent(n) {
	const promises = Array.from({ length: n }, () => invokeOnce());
	return Promise.all(promises);
}

function stats(times) {
	const sorted = [...times].sort((a, b) => a - b);
	const sum = sorted.reduce((a, b) => a + b, 0);
	const mean = sum / sorted.length;
	const mid = Math.floor(sorted.length / 2);
	const median =
		sorted.length % 2 === 0
			? (sorted[mid - 1] + sorted[mid]) / 2
			: sorted[mid];
	return {
		min: sorted[0],
		max: sorted[sorted.length - 1],
		mean,
		median,
	};
}

function printStats(label, times) {
	const s = stats(times);
	console.log(`\n=== ${label} (n=${times.length}) ===`);
	console.log(`min:    ${s.min.toFixed(2)} ms`);
	console.log(`max:    ${s.max.toFixed(2)} ms`);
	console.log(`mean:   ${s.mean.toFixed(2)} ms`);
	console.log(`median: ${s.median.toFixed(2)} ms`);
}

async function main() {
	console.log(`Target: ${FUNCTION_URL}`);
	console.log(`Runs per mode: ${RUNS}`);
	console.log(`Timestamp: ${new Date().toISOString()}`);

	console.log("\nRunning sequential invocations...");
	const seqTimes = await runSequential(RUNS);
	printStats("Sequential", seqTimes);

	console.log("\nRunning concurrent invocations...");
	const concTimes = await runConcurrent(RUNS);
	printStats("Concurrent", concTimes);

	console.log("\nRaw sequential times (ms):", JSON.stringify(seqTimes));
	console.log("\nRaw concurrent times (ms):", JSON.stringify(concTimes));
}

main().catch((err) => {
	console.error("Test run failed:", err);
	process.exit(1);
});
