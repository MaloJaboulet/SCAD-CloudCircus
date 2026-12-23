import type { RecordBlock } from '../search/blocks';

export const MAX_BENCHMARK_BYTES = 20_000_000;

/** Spread 16 equal byte windows across the ingestions. Only decode blocks touched by a window. */
export function benchmarkRecords(blocks: RecordBlock[], rawBytes: number): string[] {
	if (rawBytes <= MAX_BENCHMARK_BYTES) return blocks.flatMap((block) => block.toRecords());

	const sample: string[] = [];
	const windows = 16;
	const width = MAX_BENCHMARK_BYTES / windows;
	const stride = (rawBytes - width) / (windows - 1);
	let offset = 0;
	let window = 0;
	for (const block of blocks) {
		const end = offset + block.rawBytes;
		let budget = 0;
		while (window < windows) {
			const start = Math.round(window * stride);
			if (start >= end) break;
			budget += Math.min(end, start + width) - Math.max(offset, start);
			if (start + width > end) break;
			window++;
		}
		if (budget > 0) {
			// FM-index can stop decoding early. Conventional codecs decode one entire block.
			const records = block.toRecords(budget + block.recordCount);
			if (budget === block.rawBytes) {
				for (const record of records) sample.push(record);
			} else {
				appendSample(sample, records, budget);
			}
		}
		offset = end;
	}
	return sample;
}

/** Sample across records within a large ingestion, clipping oversized strings at UTF-8 boundaries. */
function appendSample(sample: string[], records: string[], budget: number) {
	// One long record can span the whole dataset. Split it into regions so its prefix
	// doesn't dominate the estimate, preserving UTF-16 surrogate pairs at each split.
	if (records.length === 1 && records[0].length > budget && budget >= 64) {
		const text = records[0];
		records = [];
		let start = 0;
		for (let i = 1; i <= 16; i++) {
			let end = Math.floor(i * text.length / 16);
			if (text.charCodeAt(end) >= 0xdc00 && text.charCodeAt(end) <= 0xdfff) end++;
			records.push(text.slice(start, end));
			start = end;
		}
	}
	const encoder = new TextEncoder();
	const buffer = new Uint8Array(budget);
	const groups = Math.min(16, records.length, Math.max(1, Math.floor(budget / 4)));
	let used = 0;
	for (let i = 0; i < groups; i++) {
		const end = Math.floor((i + 1) * records.length / groups);
		const target = Math.floor((i + 1) * budget / groups);
		for (let j = Math.floor(i * records.length / groups); j < end && used < target; j++) {
			const { read, written } = encoder.encodeInto(records[j], buffer.subarray(used, target));
			if (read) sample.push(records[j].slice(0, read));
			used += written;
		}
	}
}
