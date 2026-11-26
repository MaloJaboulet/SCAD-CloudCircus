import type { SearchQuery, SearchResult } from '../types';

/**
 * One storage configuration (e.g. "gzip-9", "fm-index").
 * S = how the data is kept in RAM (bytes for gzip, an index structure for fm-index).
 */
export interface Codec<S = unknown> {
	readonly id: string;
	readonly description: string;
	compress(raw: Uint8Array): S;
	decompress(stored: S): Uint8Array;
	/** Bytes this representation occupies in RAM */
	storedBytes(stored: S): number;
	/** Extra bytes a search needs temporarily (0 if it searches on the compressed data) */
	searchExtraBytes(stored: S): number;
	search(stored: S, query: SearchQuery): SearchResult;
}

export class NotImplementedError extends Error {}
