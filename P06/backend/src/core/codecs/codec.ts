import type { CompressionConfig, Match, PatternQuery } from '../types';

export interface CodecSearchResult {
	matchCount: number;
	/** At most `limit` matches */
	matches: Match[];
	decompressionRequired: boolean;
	peakTemporaryMemoryBytes: number;
}

/**
 * One compression configuration.
 * S = how the records are kept in RAM (bytes for gzip, an index structure for fm-index).
 */
export interface Codec<S = unknown> {
	readonly configuration: CompressionConfig;
	readonly label: string;
	readonly supportsRegexSearch: boolean;
	readonly requiresDecompressionForSearch: boolean;
	encode(records: string[]): S;
	decode(stored: S): string[];
	/** Bytes this representation occupies in RAM */
	storedBytes(stored: S): number;
	/** Throw unprocessable(...) if the query is not supported (e.g. regex) */
	search(stored: S, query: PatternQuery, limit: number): CodecSearchResult;
}
