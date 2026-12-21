import type { Match, PatternQuery } from './types';
import { badRequest } from './errors';

/** Searches uncompressed records. Shared by all codecs that decompress first. */
export function searchRecords(records: string[], query: PatternQuery, limit: number): { matchCount: number; matches: Match[] } {
	const regex = toRegExp(query);
	const matches: Match[] = [];
	let matchCount = 0;
	records.forEach((record, recordId) => {
		for (const m of record.matchAll(regex)) {
			if (matchCount++ < limit) matches.push({ recordId, offset: m.index });
		}
	});
	return { matchCount, matches };
}

function toRegExp({ pattern, patternType = 'substring', caseSensitive = true }: PatternQuery): RegExp {
	const source = patternType === 'regex' ? pattern : pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	try {
		return new RegExp(source, caseSensitive ? 'g' : 'gi');
	} catch {
		throw badRequest(`invalid regex: ${pattern}`);
	}
}
