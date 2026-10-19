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

// Helper: sends text to the worker and returns the parsed JSON response
async function countWords(text) {
	const res = await worker.fetch(makeRequest({ text }));
	assert.equal(res.status, 200);
	return res.json();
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
		// The worker has no type check, so .trim() throws a TypeError.
		await assert.rejects(() => worker.fetch(makeRequest({ text: 123 })));
		await assert.rejects(() => worker.fetch(makeRequest({})));
	});
});

describe("Word counting", () => {
	test("counts a single word", async () => {
		assert.deepEqual(await countWords("hello"), {
			text: "hello",
			wordCount: 1,
		});
	});

	test("counts multiple words", async () => {
		const json = await countWords("the quick brown fox");
		assert.equal(json.wordCount, 4);
	});

	test("multiple spaces between words count as one separator", async () => {
		const json = await countWords("hello     world");
		assert.equal(json.wordCount, 2);
	});

	test("leading and trailing whitespace is ignored", async () => {
		const json = await countWords("   hello world   ");
		assert.equal(json.wordCount, 2);
	});

	test("tabs and newlines count as separators", async () => {
		const json = await countWords("one\ttwo\nthree\r\nfour");
		assert.equal(json.wordCount, 4);
	});

	test("punctuation stays attached to words", async () => {
		const json = await countWords("Hello, world! How are you?");
		assert.equal(json.wordCount, 5);
	});

	test("umlauts and emojis are counted as words", async () => {
		const json = await countWords("Grüezi 👋 Zürich");
		assert.equal(json.wordCount, 3);
	});
});

describe("Response text", () => {
	test("text is returned unchanged (not trimmed)", async () => {
		const json = await countWords("  hello world  ");
		assert.equal(json.text, "  hello world  ");
	});
});

describe("Edge cases", () => {
	test("whitespace-only text returns 200 with no body", async () => {
		const res = await worker.fetch(makeRequest({ text: "    " }));
		assert.equal(res.status, 200);
		assert.equal(await res.text(), "");
	});
});
