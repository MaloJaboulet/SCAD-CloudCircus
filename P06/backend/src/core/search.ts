import type { SearchQuery } from './types';

const decoder = new TextDecoder();

/** Counts matches in uncompressed data. Shared by all codecs that decompress first. */
export function searchPlain(data: Uint8Array, query: SearchQuery): number {
	const text = decoder.decode(data);
	if (query.mode === 'regex') {
		return [...text.matchAll(new RegExp(query.pattern, 'g'))].length;
	}
	if (query.pattern.length === 0) return 0;
	let count = 0;
	for (let i = text.indexOf(query.pattern); i !== -1; i = text.indexOf(query.pattern, i + 1)) count++;
	return count;
}
