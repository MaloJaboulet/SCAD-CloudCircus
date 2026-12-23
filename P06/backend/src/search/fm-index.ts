import type { Match, PatternQuery } from '../types';
import { BitVector } from './bit-vector';
import type { BlockSearchResult, RecordBlock } from './blocks';
import { snippetEnd, SNIPPET_CONTEXT, toMatch } from './snippet';
import { buildSuffixArray } from './suffix-array';
import { WaveletTree } from './wavelet-tree';

// Symbols of the indexed text. UTF-8 bytes never exceed 0xf4, so byte + 2 still fits into one byte.
const END = 0;
const SEPARATOR = 1;
const BYTE_SHIFT = 2;
const ALPHABET_SIZE = 256;

/** Every n-th text position is stored. Smaller = faster search, more memory. */
const SAMPLE_INTERVAL = 64;

/** Rows [from, to) of the sorted suffixes. */
type RowRange = [from: number, to: number];

/**
 * Searchable compression: an FM-index over a fixed set of records.
 *
 * The constructor compresses the records and does not keep the originals. `count` and `find` work directly
 * on the compressed data. Idea: the text is reordered by its sorted suffixes (Burrows-Wheeler transform, BWT).
 * All occurrences of a pattern are then neighbours, and the pattern can be looked up from its last to its first byte.
 */
export class FmIndex implements RecordBlock {
	readonly recordCount: number;
	readonly temporaryBytes = 0;
	private readonly length: number;
	private readonly bwt: WaveletTree;
	/** smaller[s] = number of symbols in the text that are smaller than s */
	private readonly smaller = new Uint32Array(ALPHABET_SIZE + 1);
	/** Marks the rows whose text position is stored in `samples`. */
	private readonly sampledRows: BitVector;
	/** Text positions, counted in characters like JavaScript string indices. */
	private readonly samples: Uint32Array;
	/** Character position at which each record starts. */
	private readonly recordStarts: Uint32Array;

	constructor(records: string[]) {
		const text = toSymbols(records);
		const n = text.length;
		this.length = n;
		this.recordCount = records.length;
		this.recordStarts = new Uint32Array(records.length);

		const charPositions = new Uint32Array(Math.ceil(n / SAMPLE_INTERVAL));
		for (let i = 0, chars = 0, record = 0; i < n; i++) {
			if (record < records.length && (i === 0 || text[i - 1] === SEPARATOR)) this.recordStarts[record++] = chars;
			if (i % SAMPLE_INTERVAL === 0) charPositions[i / SAMPLE_INTERVAL] = chars;
			chars += charLength(text[i]);
			this.smaller[text[i] + 1]++;
		}
		for (let s = 1; s <= ALPHABET_SIZE; s++) this.smaller[s] += this.smaller[s - 1];

		const suffixes = buildSuffixArray(text, ALPHABET_SIZE);
		const bwt = new Uint8Array(n);
		const sampled = new Uint8Array(n);
		this.samples = new Uint32Array(charPositions.length);
		for (let row = 0, k = 0; row < n; row++) {
			const position = suffixes[row];
			bwt[row] = text[position === 0 ? n - 1 : position - 1];
			if (position % SAMPLE_INTERVAL === 0) {
				sampled[row] = 1;
				this.samples[k++] = charPositions[position / SAMPLE_INTERVAL];
			}
		}
		this.sampledRows = new BitVector(sampled);
		this.bwt = new WaveletTree(bwt, ALPHABET_SIZE);
	}

	/** Bytes the index occupies in RAM (its arrays, without small JavaScript object overhead). */
	get storedBytes(): number {
		return (
			this.bwt.byteLength +
			this.sampledRows.byteLength +
			this.samples.byteLength +
			this.recordStarts.byteLength +
			this.smaller.byteLength
		);
	}

	/** Substring search only: the pattern is never treated as a regular expression. */
	search({ pattern, caseSensitive }: PatternQuery, limit: number): BlockSearchResult {
		return { matchCount: this.count(pattern, caseSensitive), matches: this.find(pattern, limit, caseSensitive) };
	}

	/** Number of occurrences of the pattern. Overlapping occurrences are all counted. */
	count(pattern: string, caseSensitive = true): number {
		return this.findRows(pattern, caseSensitive).reduce((sum, [from, to]) => sum + to - from, 0);
	}

	/** Up to `limit` occurrences, sorted by position. If there are more, it is not defined which ones are returned. */
	find(pattern: string, limit: number, caseSensitive = true): Match[] {
		const matches: Match[] = [];
		for (const [from, to] of this.findRows(pattern, caseSensitive)) {
			for (let row = from; row < to && matches.length < limit; row++) matches.push(this.createMatch(row, pattern.length));
		}
		return matches.sort((a, b) => a.recordId - b.recordId || a.offset - b.offset);
	}

	get rawBytes(): number {
		return this.length - this.recordCount - 1;
	}

	/** A benchmark can stop the reverse walk early, keeping just a suffix of this block. */
	toRecords(maxSymbols = this.length - 1): string[] {
		// Row 0 is the suffix that contains only END. From there, walk through the text from back to front.
		const text = new Uint8Array(Math.min(maxSymbols, this.length - 1));
		for (let i = text.length - 1, row = 0; i >= 0; i--) {
			const { symbol, rank } = this.bwt.access(row);
			text[i] = symbol;
			row = this.smaller[symbol] + rank;
		}
		const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
		const records: string[] = [];
		// A truncated suffix may begin in the middle of a UTF-8 character.
		let start = 0;
		while (start < text.length && ((text[start] - BYTE_SHIFT) & 0xc0) === 0x80) start++;
		while (start < text.length) {
			const end = text.indexOf(SEPARATOR, start);
			records.push(decoder.decode(text.subarray(start, end).map((symbol) => symbol - BYTE_SHIFT)));
			start = end + 1;
		}
		return records;
	}

	/** Finds the rows of all suffixes that start with the pattern, reading the pattern from back to front. */
	private findRows(pattern: string, caseSensitive: boolean): RowRange[] {
		if (pattern === '') return [];
		let ranges: RowRange[] = [[0, this.length]];
		for (const char of [...pattern].reverse()) {
			const variants = (caseSensitive ? [char] : caseVariants(char)).map((variant) => new TextEncoder().encode(variant));
			ranges = ranges.flatMap((range) => variants.map((bytes) => this.extendLeft(range, bytes))).filter(([from, to]) => from < to);
		}
		return ranges;
	}

	/** Narrows a range to the rows where `bytes` comes directly before the text matched so far. */
	private extendLeft([from, to]: RowRange, bytes: Uint8Array): RowRange {
		for (let i = bytes.length - 1; i >= 0 && from < to; i--) {
			const symbol = bytes[i] + BYTE_SHIFT;
			from = this.smaller[symbol] + this.bwt.rank(symbol, from);
			to = this.smaller[symbol] + this.bwt.rank(symbol, to);
		}
		return [from, to];
	}

	private createMatch(row: number, matchLength: number): Match {
		const { recordId, offset } = this.locate(row);
		const before = this.readBefore(row, SNIPPET_CONTEXT);
		const after = this.readFrom(row, snippetEnd(0, matchLength));
		const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(Uint8Array.from([...before.bytes, ...after.bytes]));
		return toMatch({ recordId, offset, matchLength, text, textOffset: offset - before.chars, cutOff: after.cutOff });
	}

	/** Reads up to `maxChars` characters of the record that come directly before the suffix in this row. */
	private readBefore(row: number, maxChars: number): { bytes: number[]; chars: number } {
		const bytes: number[] = [];
		let chars = 0;
		let completeBytes = 0;
		while (chars < maxChars) {
			const { symbol, rank } = this.bwt.access(row);
			const length = charLength(symbol);
			if (symbol < BYTE_SHIFT || chars + length > maxChars) break;
			bytes.push(symbol - BYTE_SHIFT);
			chars += length;
			// Going backwards, a UTF-8 character is complete once its first byte is read.
			if (length > 0) completeBytes = bytes.length;
			row = this.smaller[symbol] + rank;
		}
		return { bytes: bytes.slice(0, completeBytes).reverse(), chars };
	}

	/** Reads up to `maxChars` characters of the record, starting with the suffix in this row. */
	private readFrom(row: number, maxChars: number): { bytes: number[]; cutOff: boolean } {
		const bytes: number[] = [];
		for (let chars = 0; ; ) {
			const symbol = this.firstSymbol(row);
			if (symbol < BYTE_SHIFT) return { bytes, cutOff: false };
			chars += charLength(symbol);
			if (chars > maxChars) return { bytes, cutOff: true };
			bytes.push(symbol - BYTE_SHIFT);
			// Row of the suffix that starts one position later.
			row = this.bwt.select(symbol, row - this.smaller[symbol]);
		}
	}

	/** First symbol of the suffix in this row: the last symbol s with smaller[s] <= row. */
	private firstSymbol(row: number): number {
		let low = 0;
		let high = ALPHABET_SIZE - 1;
		while (low < high) {
			const middle = (low + high + 1) >>> 1;
			if (this.smaller[middle] <= row) low = middle;
			else high = middle - 1;
		}
		return low;
	}

	private locate(row: number): { recordId: number; offset: number } {
		// Walk backwards through the text until a row with a stored position is reached.
		let steps = 0;
		let sampled = this.sampledRows.access(row);
		while (!sampled.bit) {
			const { symbol, rank } = this.bwt.access(row);
			steps += charLength(symbol);
			row = this.smaller[symbol] + rank;
			sampled = this.sampledRows.access(row);
		}
		const position = this.samples[sampled.rank] + steps;

		// Binary search for the last record that starts at or before this position.
		let low = 0;
		let high = this.recordCount - 1;
		while (low < high) {
			const middle = (low + high + 1) >>> 1;
			if (this.recordStarts[middle] <= position) low = middle;
			else high = middle - 1;
		}
		return { recordId: low, offset: position - this.recordStarts[low] };
	}
}

/** All records as one symbol sequence: record, SEPARATOR, record, SEPARATOR, ..., END. */
function toSymbols(records: string[]): Uint8Array {
	const encoder = new TextEncoder();
	const encoded = records.map((record) => encoder.encode(record));
	const text = new Uint8Array(encoded.reduce((sum, bytes) => sum + bytes.length + 1, 1));
	let position = 0;
	for (const bytes of encoded) {
		for (const byte of bytes) text[position++] = byte + BYTE_SHIFT;
		text[position++] = SEPARATOR;
	}
	text[position] = END;
	return text;
}

/** UTF-16 units that a symbol adds to a JavaScript string: counted on the first byte of each UTF-8 character. */
function charLength(symbol: number): number {
	const byte = symbol - BYTE_SHIFT;
	if (byte >= 0x80 && byte < 0xc0) return 0;
	return byte >= 0xf0 ? 2 : 1;
}

/** The character in lower and upper case. Variants with several characters (ß -> SS) are ignored. */
function caseVariants(char: string): string[] {
	const variants = [char, char.toLowerCase(), char.toUpperCase()].filter((variant) => [...variant].length === 1);
	return [...new Set(variants)];
}
