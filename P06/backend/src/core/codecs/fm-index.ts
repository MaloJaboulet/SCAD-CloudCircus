import { NotImplementedError, type Codec } from './codec';

// TODO: define the index structure (BWT, C table, sampled occurrence table, ...)
export type FmIndex = never;

// TODO: substring search directly on the index (no decompression), then regex (restricted)
export const fmIndexCodec: Codec<FmIndex> = {
	id: 'fm-index',
	description: 'FM-index, searchable without decompression',
	compress: () => {
		throw new NotImplementedError('fm-index compress');
	},
	decompress: () => {
		throw new NotImplementedError('fm-index decompress');
	},
	storedBytes: () => 0,
	searchExtraBytes: () => 0,
	search: () => {
		throw new NotImplementedError('fm-index search');
	},
};
