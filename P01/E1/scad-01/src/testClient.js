const FUNCTION_URL = "https://scad-01.martiel3.workers.dev/";
//const FUNCTION_URL = "http://localhost:8787/";
const RUNS = 100;

const testDataFiles = [
    require('./test-data/data-xlarge.json')
];

console.log(`Running ${RUNS} invocations of ${FUNCTION_URL}`);

async function invokeOnce(jsonData) {
    const start = performance.now();
    const res = await fetch(FUNCTION_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(jsonData)
    });
    if (!res.ok) throw new Error(`Status ${res.status}`);
    await res.json();
    return performance.now() - start;
}

async function runSequential(n, inputSize) {
    const times = [];
    for (let i = 0; i < n; i++) {
        times.push(await invokeOnce(inputSize));
        console.log(`Invocation ${i + 1} of ${n} complete`);
        if (i % 10 === 0) {
            console.log(`Waiting for 30 seconds...`);
            await new Promise((resolve) => setTimeout(resolve, 30000));
        }
    }
    return times;
}

async function runConcurrent(n, inputSize) {
    const promises = Array.from({length: n}, () => invokeOnce(inputSize));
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

function printStats(label, inputSize, times) {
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

    for (const jsonData of testDataFiles) {
        console.log(`\n${'='.repeat(60)}`);
        console.log(`Testing with input size: ${jsonData.size}`);
        console.log(`${'='.repeat(60)}`);

        const seqTimes = await runSequential(RUNS, jsonData);
        printStats("Sequential", jsonData.size, seqTimes);

        const concTimes = await runConcurrent(RUNS, jsonData);
        printStats("Concurrent", jsonData.size, concTimes);

        // console.log("\nWaiting 10 seconds before next input size...");
        await new Promise((resolve) => setTimeout(resolve, 10000));
    }
}

main().catch((err) => {
    console.error("Test run failed:", err);
    process.exit(1);
});