const BLOCK_BITS = 31;
const COUNT_BITS = 5;
const BLOCKS_PER_CHECKPOINT = 32;

/** BINOMIAL[n][k] = number of ways to choose k out of n */
const BINOMIAL = Array.from({ length: BLOCK_BITS + 1 }, () => new Uint32Array(BLOCK_BITS + 2));
for (let n = 0; n <= BLOCK_BITS; n++) {
	BINOMIAL[n][0] = 1;
	for (let k = 1; k <= n; k++) BINOMIAL[n][k] = BINOMIAL[n - 1][k - 1] + BINOMIAL[n - 1][k];
}
/** Bits needed to number all blocks that contain k ones */
const CODE_BITS = Array.from({ length: BLOCK_BITS + 1 }, (_, k) => Math.ceil(Math.log2(BINOMIAL[BLOCK_BITS][k])));

/**
 * Compressed bit vector (RRR). Each block of 31 bits is stored as its number of ones plus a code that says which
 * of the possible arrangements it is. Blocks with mostly equal bits, which are common in a BWT, need very few bits.
 */
export class BitVector {
	/** Number of ones in each block, 5 bits each */
	private readonly counts: Uint32Array;
	/** Arrangement code of each block, variable length */
	private readonly codes: Uint32Array;
	/** Every 32 blocks: number of ones so far, and where the next code starts */
	private readonly checkpointOnes: Uint32Array;
	private readonly checkpointCodes: Uint32Array;

	constructor(bits: Uint8Array) {
		// One extra position, so that access(bits.length) works.
		const blocks = Math.floor(bits.length / BLOCK_BITS) + 1;
		const ones = new Uint8Array(blocks);
		bits.forEach((bit, i) => (ones[Math.floor(i / BLOCK_BITS)] += bit));

		this.counts = new Uint32Array(Math.ceil((blocks * COUNT_BITS) / 32));
		this.codes = new Uint32Array(Math.ceil(ones.reduce((sum, k) => sum + CODE_BITS[k], 0) / 32));
		this.checkpointOnes = new Uint32Array(Math.ceil(blocks / BLOCKS_PER_CHECKPOINT));
		this.checkpointCodes = new Uint32Array(this.checkpointOnes.length);

		let onesSoFar = 0;
		let codeStart = 0;
		for (let block = 0; block < blocks; block++) {
			if (block % BLOCKS_PER_CHECKPOINT === 0) {
				this.checkpointOnes[block / BLOCKS_PER_CHECKPOINT] = onesSoFar;
				this.checkpointCodes[block / BLOCKS_PER_CHECKPOINT] = codeStart;
			}
			let code = 0;
			for (let i = 0, k = 0; k < ones[block]; i++) if (bits[block * BLOCK_BITS + i]) code += BINOMIAL[i][++k];
			writeBits(this.counts, block * COUNT_BITS, ones[block], COUNT_BITS);
			writeBits(this.codes, codeStart, code, CODE_BITS[ones[block]]);
			onesSoFar += ones[block];
			codeStart += CODE_BITS[ones[block]];
		}
	}

	get byteLength(): number {
		return this.counts.byteLength + this.codes.byteLength + this.checkpointOnes.byteLength + this.checkpointCodes.byteLength;
	}

	/** The bit at the given index, and the number of ones before it. */
	access(index: number): { bit: 0 | 1; rank: number } {
		const block = Math.floor(index / BLOCK_BITS);
		const checkpoint = Math.floor(block / BLOCKS_PER_CHECKPOINT);
		let rank = this.checkpointOnes[checkpoint];
		let codeStart = this.checkpointCodes[checkpoint];
		for (let b = checkpoint * BLOCKS_PER_CHECKPOINT; b < block; b++) {
			const ones = readBits(this.counts, b * COUNT_BITS, COUNT_BITS);
			rank += ones;
			codeStart += CODE_BITS[ones];
		}

		// Decode the block from its highest to its lowest bit.
		let remaining = readBits(this.counts, block * COUNT_BITS, COUNT_BITS);
		let code = readBits(this.codes, codeStart, CODE_BITS[remaining]);
		const target = index - block * BLOCK_BITS;
		let bit: 0 | 1 = 0;
		for (let i = BLOCK_BITS - 1; i >= target && remaining > 0; i--) {
			if (code < BINOMIAL[i][remaining]) continue;
			code -= BINOMIAL[i][remaining--];
			if (i === target) bit = 1;
		}
		return { bit, rank: rank + remaining };
	}

	/** Reverse of access: the index of the n-th (from 0) bit with the given value. */
	select(bit: 0 | 1, n: number): number {
		const bitsPerCheckpoint = BLOCKS_PER_CHECKPOINT * BLOCK_BITS;
		const countBefore = (checkpoint: number) =>
			bit ? this.checkpointOnes[checkpoint] : checkpoint * bitsPerCheckpoint - this.checkpointOnes[checkpoint];

		// Binary search for the last checkpoint with at most n such bits before it.
		let low = 0;
		let high = this.checkpointOnes.length - 1;
		while (low < high) {
			const middle = (low + high + 1) >>> 1;
			if (countBefore(middle) <= n) low = middle;
			else high = middle - 1;
		}

		let left = n - countBefore(low);
		let codeStart = this.checkpointCodes[low];
		let block = low * BLOCKS_PER_CHECKPOINT;
		let ones = readBits(this.counts, block * COUNT_BITS, COUNT_BITS);
		for (let count = bit ? ones : BLOCK_BITS - ones; count <= left; count = bit ? ones : BLOCK_BITS - ones) {
			left -= count;
			codeStart += CODE_BITS[ones];
			block++;
			ones = readBits(this.counts, block * COUNT_BITS, COUNT_BITS);
		}

		// Decode the block from its highest to its lowest bit, so count the wanted bits from the end.
		let code = readBits(this.codes, codeStart, CODE_BITS[ones]);
		let fromEnd = (bit ? ones : BLOCK_BITS - ones) - left;
		let i = BLOCK_BITS;
		while (fromEnd > 0) {
			i--;
			const isOne = ones > 0 && code >= BINOMIAL[i][ones];
			if (isOne) code -= BINOMIAL[i][ones--];
			if (isOne === (bit === 1)) fromEnd--;
		}
		return block * BLOCK_BITS + i;
	}
}

function writeBits(words: Uint32Array, position: number, value: number, width: number): void {
	if (width === 0) return;
	const word = Math.floor(position / 32);
	const shift = position % 32;
	words[word] |= value << shift;
	if (shift + width > 32) words[word + 1] |= value >>> (32 - shift);
}

function readBits(words: Uint32Array, position: number, width: number): number {
	if (width === 0) return 0;
	const word = Math.floor(position / 32);
	const shift = position % 32;
	let value = words[word] >>> shift;
	if (shift + width > 32) value |= words[word + 1] << (32 - shift);
	return (value & ((1 << width) - 1)) >>> 0;
}
