import type { Codec } from './codec';
import { notImplemented } from '../errors';

// TODO: implement with fflate (gzipSync / gunzipSync); search = decode + searchRecords
export function gzipCodec(level: number): Codec<Uint8Array> {
	return {
		configuration: { mode: 'conventional', conventional: { algorithm: 'gzip', level } },
		label: `gzip level ${level}`,
		supportsRegexSearch: true,
		requiresDecompressionForSearch: true,
		encode: () => {
			throw notImplemented('gzip encode');
		},
		decode: () => {
			throw notImplemented('gzip decode');
		},
		storedBytes: (stored) => stored.byteLength,
		search: () => {
			throw notImplemented('gzip search');
		},
	};
}
