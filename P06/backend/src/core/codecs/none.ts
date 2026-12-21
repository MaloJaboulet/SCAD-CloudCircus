import type { Codec } from './codec';
import { searchRecords } from '../search';

/** Reference implementation: raw records, no compression. */
export const noneCodec: Codec<string[]> = {
	configuration: { mode: 'none' },
	label: 'no compression',
	supportsRegexSearch: true,
	requiresDecompressionForSearch: false,
	encode: (records) => [...records],
	decode: (stored) => [...stored],
	storedBytes: (stored) => stored.reduce((sum, r) => sum + new TextEncoder().encode(r).byteLength, 0),
	search: (stored, query, limit) => ({ ...searchRecords(stored, query, limit), decompressionRequired: false, peakTemporaryMemoryBytes: 0 }),
};
