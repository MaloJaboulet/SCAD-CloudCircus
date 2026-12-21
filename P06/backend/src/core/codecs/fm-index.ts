import type { Codec } from './codec';
import { notImplemented } from '../errors';

// TODO: define the index structure (BWT, C table, sampled occurrence table, ...)
export type FmIndex = never;

// TODO: substring search directly on the index (no decompression); regex -> unprocessable(...) or restricted
export const fmIndexCodec: Codec<FmIndex> = {
	configuration: { mode: 'searchable', searchable: { technique: 'fm-index' } },
	label: 'FM-index',
	supportsRegexSearch: false,
	requiresDecompressionForSearch: false,
	encode: () => {
		throw notImplemented('fm-index encode');
	},
	decode: () => {
		throw notImplemented('fm-index decode');
	},
	storedBytes: () => 0,
	search: () => {
		throw notImplemented('fm-index search');
	},
};
