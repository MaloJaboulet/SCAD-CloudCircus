/**
 * Tests for the weather function. Run with: npm test
 */

import { exports } from "cloudflare:workers";
import { describe, it, expect } from "vitest";

function post(body) {
	return exports.default.fetch("http://example.com/", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body,
	});
}

// e.g. "2026-11-09T10:24", some hours from now
function inHours(hours) {
	return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString().slice(0, 16);
}

describe("weather function", () => {
	it("returns weather for 2 route points", async () => {
		const response = await post(
			JSON.stringify([
				{ lat: 46.95, lon: 7.44, ele: 540, time: inHours(1) },
				{ lat: 46.97, lon: 7.46, time: inHours(2) },
			]),
		);
		const data = await response.json();
		console.log(JSON.stringify(data, null, 2));

		expect(response.status).toBe(200);
		expect(data.count).toBe(2);
		expect(data.results[0].weather.temperature).toBeTypeOf("number");
		expect(data.results[0].weather.description).toBeTypeOf("string");
	});

	it("rejects invalid JSON with 400", async () => {
		const response = await post("not json");
		expect(response.status).toBe(400);
	});

	it("rejects invalid coordinates with 400", async () => {
		const response = await post(JSON.stringify([{ lat: 200, lon: 8.54, time: inHours(1) }]));
		expect(response.status).toBe(400);
	});

	it("rejects a time more than 15 days ahead with 400", async () => {
		const response = await post(JSON.stringify([{ lat: 46.95, lon: 7.44, time: inHours(24 * 30) }]));
		expect(response.status).toBe(400);
	});

	it("rejects payloads larger than 1 MB with 413", async () => {
		const response = await post("x".repeat(1024 * 1024 + 1));
		expect(response.status).toBe(413);
	});
});
