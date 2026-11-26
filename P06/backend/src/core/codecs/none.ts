import type { Codec } from './codec';
import { searchPlain } from '../search';

/** Reference implementation: raw data, no compression. */
export const noneCodec: Codec<Uint8Array> = {
	id: 'none',
	description: 'No compression',
	compress: (raw) => raw,
	decompress: (stored) => stored,
	storedBytes: (stored) => stored.byteLength,
	searchExtraBytes: () => 0,
	search: (stored, query) => ({ count: searchPlain(stored, query), decompressed: false }),
};
