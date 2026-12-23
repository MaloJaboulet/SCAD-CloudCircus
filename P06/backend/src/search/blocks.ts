import type { Compressor } from '../core/compression';
import type { Match, PatternQuery } from '../types';
import { snippetEnd, SNIPPET_CONTEXT, toMatch } from './snippet';

export interface BlockSearchResult {
	/** Number of all matches, also those above the limit. */
	matchCount: number;
	matches: Match[];
}

/** A fixed set of records in RAM. Each compression mode has its own implementation (see also FmIndex). */
export interface RecordBlock {
	readonly recordCount: number;
	readonly rawBytes: number;
	/** Bytes the block occupies in RAM. */
	readonly storedBytes: number;
	/** Extra bytes needed while the block is searched. 0 if it does not have to be decompressed. */
	readonly temporaryBytes: number;
	search(query: PatternQuery, limit: number): BlockSearchResult;
	/** Restores the original records, to switch to another compression mode. */
	toRecords(maxSymbols?: number): string[];
}

/** No compression: keeps the records as strings. */
export class PlainBlock implements RecordBlock {
	readonly recordCount: number;
	readonly storedBytes: number;
	readonly temporaryBytes = 0;

	constructor(private readonly records: string[]) {
		this.recordCount = records.length;
		this.storedBytes = utf8Length(records);
	}

	get rawBytes(): number {
		return this.storedBytes;
	}

	search(query: PatternQuery, limit: number): BlockSearchResult {
		return searchRecords(this.records, query, limit);
	}

	toRecords(): string[] {
		return this.records;
	}
}

/** Conventional compression: every search decompresses the block and drops the decompressed copy afterwards. */
export class CompressedBlock implements RecordBlock {
	readonly recordCount: number;
	readonly rawBytes: number;
	readonly storedBytes: number;
	readonly temporaryBytes: number;
	private readonly data: Uint8Array;

	constructor(
		records: string[],
		private readonly compressor: Compressor,
	) {
		const raw = new TextEncoder().encode(JSON.stringify(records));
		// Copied, because zlib may return a small view of a much larger buffer, which would stay in RAM.
		this.data = new Uint8Array(compressor.compress(raw));
		this.rawBytes = utf8Length(records);
		this.recordCount = records.length;
		this.storedBytes = this.data.byteLength;
		this.temporaryBytes = raw.byteLength;
	}

	search(query: PatternQuery, limit: number): BlockSearchResult {
		return searchRecords(this.toRecords(), query, limit);
	}

	toRecords(): string[] {
		return JSON.parse(new TextDecoder().decode(this.compressor.decompress(this.data)));
	}
}

/** Throws a SyntaxError if the pattern is not a valid regular expression. */
export function toRegExp({ pattern, patternType, caseSensitive = true }: PatternQuery): RegExp {
	// Substrings: escape special characters. The lookahead (?=...) also finds overlapping matches, like the FM-index.
	const source = patternType === 'regex' ? pattern : `(?=${pattern.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')})`;
	return new RegExp(source, caseSensitive ? 'g' : 'gi');
}

/** Size of the records as UTF-8 text. */
export function utf8Length(records: string[]): number {
	const encoder = new TextEncoder();
	return records.reduce((total, record) => total + encoder.encode(record).byteLength, 0);
}

function createMatch(record: string, recordId: number, offset: number, matchLength: number): Match {
	let start = Math.max(0, offset - SNIPPET_CONTEXT);
	let end = Math.min(record.length, snippetEnd(offset, matchLength));
	// Do not cut characters like emojis in half: they take two positions in a JavaScript string.
	if (start < offset && splitsCharacter(record, start)) start++;
	if (splitsCharacter(record, end)) end--;
	return toMatch({ recordId, offset, matchLength, text: record.slice(start, end), textOffset: start, cutOff: end < record.length });
}

function splitsCharacter(text: string, index: number): boolean {
	return /^[\uD800-\uDBFF][\uDC00-\uDFFF]$/.test(text.slice(Math.max(0, index - 1), index + 1));
}

function searchRecords(records: string[], query: PatternQuery, limit: number): BlockSearchResult {
	const regex = toRegExp(query);
	const matches: Match[] = [];
	let matchCount = 0;
	records.forEach((record, recordId) => {
		for (const { index, 0: text } of record.matchAll(regex)) {
			matchCount++;
			if (matches.length < limit) {
				matches.push(createMatch(record, recordId, index, query.patternType === 'regex' ? text.length : query.pattern.length));
			}
		}
	});
	return { matchCount, matches };
}
