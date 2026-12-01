import { NotImplementedError, type Codec } from './codec';

// TODO: implement with fflate (gzipSync / gunzipSync); search = decompress + searchPlain
export function gzipCodec(level: 1 | 6 | 9): Codec<Uint8Array> {
	return {
		id: `gzip-${level}`,
		description: `gzip, level ${level}`,
		compress: () => {
			throw new NotImplementedError('gzip compress');
		},
		decompress: () => {
			throw new NotImplementedError('gzip decompress');
		},
		storedBytes: (stored) => stored.byteLength,
		searchExtraBytes: () => 0, // TODO: size of the decompressed data
		search: () => {
			throw new NotImplementedError('gzip search');
		},
	};
}
