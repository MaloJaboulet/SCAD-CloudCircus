import type { Match } from '../types';

/** Characters shown before and after a match. */
export const SNIPPET_CONTEXT = 40;
/** Longer matches are cut off in the snippet. */
const MAX_SHOWN_MATCH = 200;

/** Position up to which a snippet may show the record. */
export function snippetEnd(offset: number, matchLength: number): number {
	return offset + (matchLength > MAX_SHOWN_MATCH ? MAX_SHOWN_MATCH : matchLength + SNIPPET_CONTEXT);
}

interface MatchText {
	recordId: number;
	offset: number;
	matchLength: number;
	/** Part of the record around the match. */
	text: string;
	/** Position in the record at which `text` starts. */
	textOffset: number;
	/** True if the record continues after `text`. */
	cutOff: boolean;
}

export function toMatch({ recordId, offset, matchLength, text, textOffset, cutOff }: MatchText): Match {
	const snippet = `${textOffset > 0 ? '…' : ''}${text}${cutOff ? '…' : ''}`;
	return { recordId, offset, snippet, snippetOffset: textOffset, matchLength };
}
