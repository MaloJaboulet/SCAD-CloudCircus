import { BitVector } from './bit-vector';

interface TreeNode {
	count: number;
	/** Set for leaves only. */
	symbol: number;
	children?: [TreeNode, TreeNode];
	/** One bit per symbol in this node: which child it belongs to. */
	bits?: BitVector;
}

/** Stores a symbol sequence as bit vectors in a Huffman tree, so frequent symbols need fewer bits. */
export class WaveletTree {
	readonly byteLength: number;
	private readonly root: TreeNode;
	/** Path from the root to each symbol. */
	private readonly paths: number[][] = [];

	constructor(symbols: Uint8Array, alphabetSize: number) {
		const counts = new Uint32Array(alphabetSize);
		for (const symbol of symbols) counts[symbol]++;

		const nodes: TreeNode[] = [];
		counts.forEach((count, symbol) => count > 0 && nodes.push({ count, symbol }));
		while (nodes.length > 1) {
			nodes.sort((a, b) => b.count - a.count);
			const children: [TreeNode, TreeNode] = [nodes.pop()!, nodes.pop()!];
			nodes.push({ count: children[0].count + children[1].count, symbol: -1, children });
		}
		this.root = nodes[0];
		this.collectPaths(this.root, []);
		this.byteLength = this.fill(this.root, symbols, 0);
	}

	/** Occurrences of the symbol before the given index. */
	rank(symbol: number, index: number): number {
		const path = this.paths[symbol];
		if (!path) return 0;
		let node = this.root;
		for (const bit of path) {
			const ones = node.bits!.access(index).rank;
			index = bit ? ones : index - ones;
			node = node.children![bit];
		}
		return index;
	}

	/** The symbol at the given index, and how often it occurs before that index. */
	access(index: number): { symbol: number; rank: number } {
		let node = this.root;
		while (node.children) {
			const { bit, rank } = node.bits!.access(index);
			index = bit ? rank : index - rank;
			node = node.children[bit];
		}
		return { symbol: node.symbol, rank: index };
	}

	/** Reverse of access: the index of the n-th (from 0) occurrence of the symbol. */
	select(symbol: number, n: number): number {
		const path = this.paths[symbol];
		const nodes = [this.root];
		for (const bit of path) nodes.push(nodes[nodes.length - 1].children![bit]);
		let index = n;
		for (let depth = path.length - 1; depth >= 0; depth--) index = nodes[depth].bits!.select(path[depth] as 0 | 1, index);
		return index;
	}

	private collectPaths(node: TreeNode, path: number[]): void {
		if (!node.children) this.paths[node.symbol] = path;
		else node.children.forEach((child, bit) => this.collectPaths(child, [...path, bit]));
	}

	/** Creates the bit vectors of a node and everything below it. Returns their size in bytes. */
	private fill(node: TreeNode, symbols: Uint8Array, depth: number): number {
		if (!node.children) return 0;
		const bits = symbols.map((symbol) => this.paths[symbol][depth]);
		node.bits = new BitVector(bits);
		const left = symbols.filter((_, i) => bits[i] === 0);
		const right = symbols.filter((_, i) => bits[i] === 1);
		return node.bits.byteLength + this.fill(node.children[0], left, depth + 1) + this.fill(node.children[1], right, depth + 1);
	}
}
