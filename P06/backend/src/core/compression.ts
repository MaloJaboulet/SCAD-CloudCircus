import type { CompressionConfig } from '../types';

export interface Compressor {
	compress(data: Uint8Array): Uint8Array;
	decompress(data: Uint8Array): Uint8Array;
}

/** Creates the compressor for a conventional configuration. Passed in by the entry point, because node:zlib does not exist in WASM. */
export type CompressorFactory = (options: NonNullable<CompressionConfig['conventional']>) => Compressor;
