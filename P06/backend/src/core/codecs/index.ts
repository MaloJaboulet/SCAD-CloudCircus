import type { Algorithm, CompressionConfig } from '../types';
import type { Codec } from './codec';
import { unprocessable } from '../errors';
import { noneCodec } from './none';
import { gzipCodec } from './gzip';
import { fmIndexCodec } from './fm-index';

/** Conventional algorithms (GET /algorithms). New algorithm = new file + one entry here. */
export const algorithms: (Algorithm & { create: (level: number) => Codec })[] = [
	{ name: 'gzip', minLevel: 1, maxLevel: 9, defaultLevel: 6, create: gzipCodec as (level: number) => Codec },
];

/** Searchable techniques. New technique = new file + one entry here. */
const searchable: Record<string, Codec> = {
	'fm-index': fmIndexCodec as Codec,
};

/** Presets for GET /configurations */
export const presets: CompressionConfig[] = [
	{ mode: 'none' },
	{ mode: 'conventional', conventional: { algorithm: 'gzip', level: 1 } },
	{ mode: 'conventional', conventional: { algorithm: 'gzip', level: 6 } },
	{ mode: 'conventional', conventional: { algorithm: 'gzip', level: 9 } },
	{ mode: 'searchable', searchable: { technique: 'fm-index' } },
];

export function codecFor(config: CompressionConfig): Codec {
	switch (config.mode) {
		case 'none':
			return noneCodec as Codec;
		case 'conventional': {
			const { algorithm, level } = config.conventional ?? {};
			const algo = algorithms.find((a) => a.name === algorithm);
			if (!algo || level === undefined || level < algo.minLevel || level > algo.maxLevel) {
				throw unprocessable(`unsupported conventional configuration: ${algorithm} level ${level}`);
			}
			return algo.create(level);
		}
		case 'searchable':
		case 'computable': {
			const codec = searchable[config.searchable?.technique ?? ''];
			if (!codec) throw unprocessable(`unsupported technique: ${config.searchable?.technique}`);
			return codec;
		}
		default:
			throw unprocessable(`unsupported mode: ${config.mode}`);
	}
}
