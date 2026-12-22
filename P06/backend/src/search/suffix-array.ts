/**
 * Returns the start positions of all suffixes of `text` in sorted order.
 * Uses the SA-IS algorithm (Nong, Zhang, Chan 2009), which runs in linear time.
 *
 * All values must be in [0, alphabetSize), and the last value must be 0 and occur only there.
 */
export function buildSuffixArray(text: Uint8Array | Int32Array, alphabetSize: number): Int32Array {
	const n = text.length;
	const sa = new Int32Array(n).fill(-1);
	if (n === 1) {
		sa[0] = 0;
		return sa;
	}

	// A suffix is "S-type" if it is smaller than the suffix one position to its right.
	const isSType = new Uint8Array(n);
	isSType[n - 1] = 1;
	for (let i = n - 2; i >= 0; i--) {
		if (text[i] < text[i + 1] || (text[i] === text[i + 1] && isSType[i + 1])) isSType[i] = 1;
	}
	// LMS = leftmost S-type position of a run. Sorting these suffixes is enough to derive all others.
	const isLms = (i: number) => i > 0 && isSType[i] === 1 && isSType[i - 1] === 0;

	const counts = new Int32Array(alphabetSize);
	for (let i = 0; i < n; i++) counts[text[i]]++;

	// Step 1: roughly sort the LMS positions.
	let tails = bucketTails(counts);
	for (let i = 1; i < n; i++) if (isLms(i)) sa[--tails[text[i]]] = i;
	induceSort(text, sa, isSType, counts);

	// Step 2: give equal LMS substrings the same name, in sorted order.
	let lmsCount = 0;
	for (let i = 0; i < n; i++) if (isLms(sa[i])) sa[lmsCount++] = sa[i];
	const names = new Int32Array(n).fill(-1);
	let nameCount = 0;
	for (let i = 0; i < lmsCount; i++) {
		if (i === 0 || !sameLmsSubstring(text, isSType, isLms, sa[i - 1], sa[i])) nameCount++;
		names[sa[i]] = nameCount - 1;
	}

	// Step 3: sort the LMS suffixes exactly, recursively if some names are equal.
	const lmsPositions = new Int32Array(lmsCount);
	const reduced = new Int32Array(lmsCount);
	for (let i = 0, k = 0; i < n; i++) {
		if (names[i] < 0) continue;
		lmsPositions[k] = i;
		reduced[k++] = names[i];
	}
	let lmsOrder: Int32Array;
	if (nameCount < lmsCount) {
		lmsOrder = buildSuffixArray(reduced, nameCount);
	} else {
		lmsOrder = new Int32Array(lmsCount);
		for (let i = 0; i < lmsCount; i++) lmsOrder[reduced[i]] = i;
	}

	// Step 4: derive the order of all suffixes from the sorted LMS suffixes.
	sa.fill(-1);
	tails = bucketTails(counts);
	for (let i = lmsCount - 1; i >= 0; i--) {
		const position = lmsPositions[lmsOrder[i]];
		sa[--tails[text[position]]] = position;
	}
	induceSort(text, sa, isSType, counts);
	return sa;
}

function induceSort(text: Uint8Array | Int32Array, sa: Int32Array, isSType: Uint8Array, counts: Int32Array): void {
	const heads = bucketHeads(counts);
	for (let i = 0; i < sa.length; i++) {
		const previous = sa[i] - 1;
		if (previous >= 0 && !isSType[previous]) sa[heads[text[previous]]++] = previous;
	}
	const tails = bucketTails(counts);
	for (let i = sa.length - 1; i >= 0; i--) {
		const previous = sa[i] - 1;
		if (previous >= 0 && isSType[previous]) sa[--tails[text[previous]]] = previous;
	}
}

function sameLmsSubstring(
	text: Uint8Array | Int32Array,
	isSType: Uint8Array,
	isLms: (i: number) => boolean,
	a: number,
	b: number,
): boolean {
	for (let d = 0; ; d++) {
		if (text[a + d] !== text[b + d] || isSType[a + d] !== isSType[b + d]) return false;
		if (d > 0 && (isLms(a + d) || isLms(b + d))) return isLms(a + d) && isLms(b + d);
	}
}

/** First index of each symbol's bucket in the suffix array. */
function bucketHeads(counts: Int32Array): Int32Array {
	const heads = new Int32Array(counts.length);
	for (let c = 1; c < counts.length; c++) heads[c] = heads[c - 1] + counts[c - 1];
	return heads;
}

/** Index after the last entry of each symbol's bucket in the suffix array. */
function bucketTails(counts: Int32Array): Int32Array {
	const tails = new Int32Array(counts.length);
	for (let c = 0, sum = 0; c < counts.length; c++) tails[c] = sum += counts[c];
	return tails;
}
