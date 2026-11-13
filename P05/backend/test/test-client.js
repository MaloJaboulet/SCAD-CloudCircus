const http = require('http');

const BASE_URL = 'http://localhost:3000';

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`${message}`);
        passed++;
    } else {
        console.error(`${message}`);
        failed++;
    }
}

function request(method, path, body = null) {
    return new Promise((resolve, reject) => {
        const url = new URL(path, BASE_URL);
        const options = {
            hostname: url.hostname,
            port: url.port,
            path: url.pathname,
            method: method,
            headers: {
                'Content-Type': 'application/json'
            }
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
        if (body) {
            req.write(JSON.stringify(body));
        }
        req.end();
    });
}

function delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

async function testHealthCheck() {
    console.log('\n--- Test: GET /health ---');
    const { status, body } = await request('GET', '/health');
    assert(status === 200, `Status is 200 (got ${status})`);
    assert(body === 'Health check: OK', `Body contains "Health check: OK"`);
}

async function testInsertPricing() {
    console.log('\n--- Test: POST /pricing (insert new entry) ---');
    const entry = {
        provider: 'AWS',
        instance_type: 'g4dn.xlarge',
        gpu_ram: 16,
        price_usd_h: 0.526,
        source_url: 'https://aws.amazon.com/ec2/instance-types/',
        timestamp: new Date().toISOString()
    };

    const { status, body } = await request('POST', '/pricing', entry);
    assert(status === 201, `Status is 201 Created (got ${status})`);
    assert(body && body.message === 'Entry inserted successfully', `Response confirms insertion`);
}

async function testInsertDuplicate() {
    console.log('\n--- Test: POST /pricing (duplicate entry) ---');
    const entry = {
        provider: 'AWS',
        instance_type: 'g4dn.xlarge',
        gpu_ram: 16,
        price_usd_h: 0.526,
        source_url: 'https://aws.amazon.com/ec2/instance-types/',
        timestamp: '2026-11-13T10:00:00.000Z'
    };

    // Insert first time
    await request('POST', '/pricing', entry);
    await delay(100);

    // Insert duplicate
    const { status, body } = await request('POST', '/pricing', entry);
    assert(status === 409, `Status is 409 Conflict for duplicate (got ${status})`);
    assert(body && body.message === 'Entry already exists', `Response confirms duplicate`);
}

async function testGetAllPricing() {
    console.log('\n--- Test: GET /pricing (retrieve all) ---');
    const { status, body } = await request('GET', '/pricing');
		console.log('Response body:', body);
    assert(status === 200, `Status is 200 (got ${status})`);
    assert(Array.isArray(body), `Response body is an array`);
    assert(body.length > 0, `At least one entry returned (got ${body.length})`);

    if (body.length > 0) {
        const first = body[0];
        assert(typeof first.provider === 'string', 'Entry has provider field');
        assert(typeof first.instance_type === 'string', 'Entry has instance_type field');
        assert(typeof first.gpu_ram === 'number', 'Entry has gpu_ram field');
        assert(typeof first.price_usd_h === 'number', 'Entry has price_usd_h field');
        assert(typeof first.source_url === 'string', 'Entry has source_url field');
        assert(typeof first.timestamp === 'string', 'Entry has timestamp field');
    }
}

async function testMultipleProviders() {
    console.log('\n--- Test: POST /pricing (multiple providers) ---');
    const entries = [
        {
            provider: 'Azure',
            instance_type: 'NC6s_v3',
            gpu_ram: 16,
            price_usd_h: 3.36,
            source_url: 'https://azure.microsoft.com/pricing/',
            timestamp: new Date().toISOString()
        },
        {
            provider: 'AWS',
            instance_type: 'p3.2xlarge',
            gpu_ram: 16,
            price_usd_h: 3.06,
            source_url: 'https://aws.amazon.com/ec2/instance-types/',
            timestamp: new Date().toISOString()
        }
    ];

    for (const entry of entries) {
        const { status } = await request('POST', '/pricing', entry);
        assert(status === 201, `Inserted ${entry.provider} ${entry.instance_type} successfully`);
        await delay(50);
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
        console.log('Skipped: not enough entries to verify ordering');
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
        await testInsertPricing();
        await testInsertDuplicate();
        await testMultipleProviders();
        await testGetAllPricing();
        await testPricingOrderedByTimestamp();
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
