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

describe("Input validation", () => {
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

	test("non-string text returns 400", async () => {
		for (const text of [123, null, ["a"], undefined]) {
			const res = await worker.fetch(makeRequest({ text }));
			assert.equal(res.status, 400);
			assert.deepEqual(await res.json(), { error: "Text must be a string" });
		}
	});

	test("whitespace-only text returns 400", async () => {
		const res = await worker.fetch(makeRequest({ text: "   \n\t  " }));
		assert.equal(res.status, 400);
		assert.deepEqual(await res.json(), {
			error: "Text must not contain only whitespace",
		});
	});

	test("text that is empty after tag removal returns 400", async () => {
		const res = await worker.fetch(makeRequest({ text: "<b></b><i> </i>" }));
		assert.equal(res.status, 400);
	});
});

describe("Length limit", () => {
	test("10000 characters are accepted", async () => {
		const res = await worker.fetch(makeRequest({ text: "a".repeat(10000) }));
		assert.equal(res.status, 200);
	});

	test("10001 characters return 400", async () => {
		const res = await worker.fetch(makeRequest({ text: "a".repeat(10001) }));
		assert.equal(res.status, 400);
		assert.deepEqual(await res.json(), { error: "Text is too long" });
	});
});

describe("Processing", () => {
	test("valid text is returned unchanged", async () => {
		const res = await worker.fetch(makeRequest({ text: "Hello world" }));
		assert.equal(res.status, 200);
		assert.deepEqual(await res.json(), { text: "Hello world", valid: true });
	});

	test("HTML tags are removed", async () => {
		const res = await worker.fetch(
			makeRequest({ text: "Hello <b>world</b>!" })
		);
		assert.deepEqual(await res.json(), { text: "Hello world!", valid: true });
	});

	test("script tags are removed", async () => {
		const res = await worker.fetch(
			makeRequest({ text: "<script>alert(1)</script>Hi" })
		);
		const json = await res.json();
		assert.equal(res.status, 200);
		assert.ok(!json.text.includes("<script>"));
		assert.ok(!json.text.includes("</script>"));
	});
});
