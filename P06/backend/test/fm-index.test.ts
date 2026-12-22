import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FmIndex } from '../src/search/fm-index';

const file = readFileSync(new URL('./data/Martin_Luther_Uebersetzung_1912.txt', import.meta.url));
const text = new TextDecoder('windows-1252').decode(file); // the file is not UTF-8
const index = new FmIndex([text]);

/** Normal text search, to compare the index with. */
function normalSearch(content: string, pattern: string): number[] {
	const offsets: number[] = [];
	for (let i = content.indexOf(pattern); i >= 0; i = content.indexOf(pattern, i + 1)) offsets.push(i);
	return offsets;
}

for (const pattern of ['Am Anfang schuf Gott', 'Jesus', 'Nächsten', 'Computer']) {
	test(`finds "${pattern}" at the same positions as a normal search`, () => {
		const expected = normalSearch(text, pattern);
		const found = index.find(pattern, 10_000).map((match) => match.offset);
		console.log(`"${pattern}": ${index.count(pattern)} matches`);
		assert.equal(index.count(pattern), expected.length);
		assert.deepEqual(found, expected);
	});
}

test('can ignore upper and lower case', () => {
	assert.equal(index.count('jesus', false), normalSearch(text.toLowerCase(), 'jesus').length);
});

test('restores the original text', () => {
	assert.ok(index.toRecords()[0] === text);
});

test('needs less than half of the original memory', () => {
	console.log(`original: ${file.length} bytes, compressed: ${index.storedBytes} bytes`);
	assert.ok(index.storedBytes < file.length / 2);
});
