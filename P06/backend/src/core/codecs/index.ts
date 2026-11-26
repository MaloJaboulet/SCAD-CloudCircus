import type { Codec } from './codec';
import { noneCodec } from './none';
import { gzipCodec } from './gzip';
import { fmIndexCodec } from './fm-index';

/** All available configurations. New codec = new file + one line here. */
export const codecs: Codec[] = [noneCodec, gzipCodec(1), gzipCodec(6), gzipCodec(9), fmIndexCodec] as Codec[];

export function getCodec(id: string): Codec | undefined {
	return codecs.find((c) => c.id === id);
}
