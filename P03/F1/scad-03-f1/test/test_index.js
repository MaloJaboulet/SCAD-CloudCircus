import { test, describe } from "node:test";
import assert from "node:assert/strict";

import worker from "../src/index.js";

// Helper: builds a POST request with a JSON body (or a raw string body)
function makeRequest(body, raw = false) {
	return new Request("http://localhost/", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: raw ? body : JSON.stringify(body),
	});
}

describe("Input handling", () => {
	test("invalid JSON returns 400", async () => {
		const res = await worker.fetch(makeRequest("{broken", true));
		assert.equal(res.status, 400);
		assert.deepEqual(await res.json(), { error: "Invalid JSON" });
	});

	test("empty text returns 200 with no body", async () => {
		const res = await worker.fetch(makeRequest({ text: "" }));
		assert.equal(res.status, 200);
		assert.equal(await res.text(), "");
	});

	test("non-string text is not handled (current behavior: throws)", async () => {
		// The worker has no type check, so toLowerCase() throws a TypeError.
		await assert.rejects(() => worker.fetch(makeRequest({ text: 123 })));
		await assert.rejects(() => worker.fetch(makeRequest({})));
	});
});

describe("Lowercase conversion", () => {
	test("uppercase text is converted to lowercase", async () => {
		const res = await worker.fetch(makeRequest({ text: "HELLO WORLD" }));
		assert.equal(res.status, 200);
		assert.deepEqual(await res.json(), { text: "hello world", valid: true });
	});

	test("mixed case text is converted to lowercase", async () => {
		const res = await worker.fetch(makeRequest({ text: "HeLLo WoRLd" }));
		assert.deepEqual(await res.json(), { text: "hello world", valid: true });
	});

	test("already lowercase text stays unchanged", async () => {
		const res = await worker.fetch(makeRequest({ text: "hello" }));
		assert.deepEqual(await res.json(), { text: "hello", valid: true });
	});

	test("umlauts, digits and symbols are handled correctly", async () => {
		const res = await worker.fetch(makeRequest({ text: "ÄÖÜ 123 !?" }));
		assert.deepEqual(await res.json(), { text: "äöü 123 !?", valid: true });
	});
});
