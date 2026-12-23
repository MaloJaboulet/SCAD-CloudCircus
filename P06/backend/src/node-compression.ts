import { constants, gunzipSync, gzipSync, zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import type { CompressorFactory } from './core/compression';

/** gzip and zstd from Node.js. Only available in the Docker container. */
export const createNodeCompressor: CompressorFactory = ({ algorithm, level }) => {
	switch (algorithm) {
		case 'gzip':
			return { compress: (data) => gzipSync(data, { level }), decompress: (data) => gunzipSync(data) };
		case 'zstd':
			return {
				compress: (data) => zstdCompressSync(data, { params: { [constants.ZSTD_c_compressionLevel]: level } }),
				decompress: (data) => zstdDecompressSync(data),
			};
		default:
			throw new Error(`Unknown compression algorithm: ${algorithm}`);
	}
};
