import type { CompressorFactory } from '../core/compression';
import { CompressedBlock, PlainBlock, utf8Length, type RecordBlock } from '../search/blocks';
import { FmIndex } from '../search/fm-index';
import type {
	CompressionConfig,
	CompressionMode,
	CountResult,
	ExecutionInfo,
	IngestResult,
	Match,
	PatternQuery,
	ReconfigureResult,
	SearchResult,
	StorageStatus,
} from '../types';

type StorageMeasurement = Pick<StorageStatus, 'storedSizeBytes' | 'reservedTemporaryBytes'> & { active: boolean };

const SEARCH_STRATEGIES: Record<CompressionMode, string> = {
	none: 'scan-uncompressed',
	conventional: 'decompress-then-scan',
	searchable: 'direct-on-compressed',
};

const INGEST_STRATEGIES: Record<CompressionMode, string> = {
	none: 'in-memory',
	conventional: 'compress',
	searchable: 'build-fm-index',
};

/** Keeps all records in RAM, in the format of the active configuration. */
export class StorageService {
	/** One block per ingest, so existing data is not compressed again. */
	private blocks: RecordBlock[] = [];
	private rawBytes = 0;
	private configuration: CompressionConfig = { mode: 'none' };

	constructor(private readonly createCompressor?: CompressorFactory) {}

	get supportsConventional(): boolean {
		return this.createCompressor !== undefined;
	}

	getConfiguration(): CompressionConfig {
		return this.configuration;
	}

	getStatus(): StorageStatus {
		const storedSizeBytes = this.storedBytes();
		return {
			configuration: this.configuration,
			recordCount: this.blocks.reduce((sum, block) => sum + block.recordCount, 0),
			rawSizeBytes: this.rawBytes,
			storedSizeBytes,
			compressionRatio: storedSizeBytes > 0 ? this.rawBytes / storedSizeBytes : undefined,
			reservedTemporaryBytes: this.temporaryBytes(),
		};
	}

	/** Measures alternative encodings of the current records without changing the stored blocks. */
	measureStorage(configurations: CompressionConfig[]): StorageMeasurement[] {
		const current = this.getStatus();
		let records: string[] | undefined;
		return configurations.map((configuration) => {
			const active = configuration.mode === current.configuration.mode
				&& configuration.conventional?.algorithm === current.configuration.conventional?.algorithm
				&& configuration.conventional?.level === current.configuration.conventional?.level
				&& configuration.searchable?.technique === current.configuration.searchable?.technique;
			if (active) return { active, storedSizeBytes: current.storedSizeBytes, reservedTemporaryBytes: current.reservedTemporaryBytes };
			if (configuration.mode === 'none') return { active, storedSizeBytes: this.rawBytes, reservedTemporaryBytes: 0 };
			if (this.blocks.length === 0) return { active, storedSizeBytes: 0, reservedTemporaryBytes: 0 };
			records ??= this.blocks.flatMap((block) => block.toRecords());
			const block = this.createBlock(records, configuration);
			return { active, storedSizeBytes: block.storedBytes, reservedTemporaryBytes: block.temporaryBytes };
		});
	}

	/** Changes the configuration and converts all stored records into one new block. */
	reconfigure(configuration: CompressionConfig): ReconfigureResult {
		const start = performance.now();
		const decompressionRequired = this.configuration.mode !== 'none' && this.blocks.length > 0;
		const records = this.blocks.flatMap((block) => block.toRecords());
		this.blocks = records.length > 0 ? [this.createBlock(records, configuration)] : [];
		this.configuration = configuration;

		return {
			status: this.getStatus(),
			execution: {
				durationMs: performance.now() - start,
				decompressionRequired,
				peakTemporaryMemoryBytes: decompressionRequired ? this.rawBytes : 0,
				strategy: 're-encode',
			},
		};
	}

	ingest(records: string[]): IngestResult {
		const start = performance.now();
		const block = this.createBlock(records, this.configuration);
		this.blocks.push(block);
		const durationMs = performance.now() - start;

		const ingestedRawBytes = utf8Length(records);
		this.rawBytes += ingestedRawBytes;
		const totalStatus = this.getStatus();
		return {
			ingestedRecords: records.length,
			ingestedRawBytes,
			ingestedStoredBytes: block.storedBytes,
			totalRecords: totalStatus.recordCount,
			rawBytes: totalStatus.rawSizeBytes,
			storedBytes: totalStatus.storedSizeBytes,
			execution: {
				durationMs,
				decompressionRequired: false,
				peakTemporaryMemoryBytes: 0,
				strategy: INGEST_STRATEGIES[this.configuration.mode],
			},
		};
	}

	search(query: PatternQuery, limit: number): SearchResult {
		const start = performance.now();
		const { matchCount, matches } = this.searchBlocks(query, limit);
		return {
			pattern: query.pattern,
			patternType: query.patternType ?? 'substring',
			matchCount,
			matches,
			truncated: matchCount > matches.length,
			execution: this.searchExecution(start),
		};
	}

	count(query: PatternQuery): CountResult {
		const start = performance.now();
		const { matchCount } = this.searchBlocks(query, 0);
		return { matchCount, execution: this.searchExecution(start) };
	}

	clear(): void {
		this.blocks = [];
		this.rawBytes = 0;
	}

	private createBlock(records: string[], { mode, conventional }: CompressionConfig): RecordBlock {
		if (mode === 'none') return new PlainBlock(records);
		if (mode === 'searchable') return new FmIndex(records);
		if (mode === 'conventional' && conventional && this.createCompressor) {
			return new CompressedBlock(records, this.createCompressor(conventional));
		}
		throw new Error(`Unsupported compression mode: ${mode}`);
	}

	private searchBlocks(query: PatternQuery, limit: number): { matchCount: number; matches: Match[] } {
		const matches: Match[] = [];
		let matchCount = 0;
		let firstRecordId = 0;
		for (const block of this.blocks) {
			const result = block.search(query, limit - matches.length);
			for (const match of result.matches) matches.push({ ...match, recordId: match.recordId + firstRecordId });
			matchCount += result.matchCount;
			firstRecordId += block.recordCount;
		}
		return { matchCount, matches };
	}

	private searchExecution(start: number): ExecutionInfo {
		return {
			durationMs: performance.now() - start,
			decompressionRequired: this.configuration.mode === 'conventional',
			peakTemporaryMemoryBytes: this.temporaryBytes(),
			strategy: SEARCH_STRATEGIES[this.configuration.mode],
		};
	}

	private storedBytes(): number {
		return this.blocks.reduce((sum, block) => sum + block.storedBytes, 0);
	}

	/** Blocks are decompressed one after the other, so only the largest one counts. */
	private temporaryBytes(): number {
		return this.blocks.reduce((max, block) => Math.max(max, block.temporaryBytes), 0);
	}
}
