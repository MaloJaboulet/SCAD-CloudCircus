const http = require('http');

const BASE_URL = 'http://localhost:3000';

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`  ✓ ${message}`);
        passed++;
    } else {
        console.error(`  ✗ ${message}`);
        failed++;
    }
}

function request(method, path) {
    return new Promise((resolve, reject) => {
        const url = new URL(path, BASE_URL);
        const options = {
            hostname: url.hostname,
            port: url.port,
            path: url.pathname,
            method: method,
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => (data += chunk));
            res.on('end', () => {
                let parsed = null;
                try {
                    parsed = JSON.parse(data);
                } catch {
                    parsed = data;
                }
                resolve({ status: res.statusCode, body: parsed });
            });
        });

        req.on('error', reject);
        req.end();
    });
}

async function testHealthCheck() {
    console.log('\n--- Test: GET /health ---');
    const { status, body } = await request('GET', '/health');
    assert(status === 200, `Status is 200 (got ${status})`);
    assert(body === 'Health check: OK', `Body is "Health check: OK"`);
}

async function testGetAllPricing() {
    console.log('\n--- Test: GET /pricing (retrieve all) ---');
    const { status, body } = await request('GET', '/pricing');
    assert(status === 200, `Status is 200 (got ${status})`);
    assert(Array.isArray(body), `Response body is an array`);

    if (body.length > 0) {
        const first = body[0];
        assert(typeof first.provider === 'string', 'Entry has provider field');
        assert(typeof first.instance_type === 'string', 'Entry has instance_type field');
        assert(typeof first.gpu_ram === 'number', 'Entry has gpu_ram field');
        assert(typeof first.price_usd_h === 'number', 'Entry has price_usd_h field');
        assert(typeof first.source_url === 'string', 'Entry has source_url field');
        assert(typeof first.timestamp === 'string', 'Entry has timestamp field');
    } else {
        console.log('  ℹ No entries returned (database may be empty — run the scraper first to seed data)');
    }
}

async function testPricingOrderedByTimestamp() {
    console.log('\n--- Test: GET /pricing (ordered by timestamp DESC) ---');
    const { body } = await request('GET', '/pricing');

    if (body.length > 1) {
        const timestamps = body.map((row) => new Date(row.timestamp).getTime());
        const isSorted = timestamps.every((ts, i) => i === 0 || ts <= timestamps[i - 1]);
        assert(isSorted, 'Results are ordered by timestamp DESC');
    } else {
        console.log('  ℹ Skipped: not enough entries to verify ordering');
    }
}

async function run() {
    console.log('========================================');
    console.log('  P05 Backend Test Client');
    console.log('========================================');
    console.log(`\nTarget: ${BASE_URL}`);
    console.log('Make sure the backend is running (docker-compose up or node src/server.js)');

    try {
        await testHealthCheck();
        await testGetAllPricing();
        await testPricingOrderedByTimestamp();
        await testPostPricingRemoved();
    } catch (err) {
        console.error('\nFatal error:', err.message);
        return;
    }

    console.log('\n========================================');
    console.log(`  Results: ${passed} passed, ${failed} failed`);
    console.log('========================================');

    if (failed > 0) {
        process.exit(1);
    }
}

run();
