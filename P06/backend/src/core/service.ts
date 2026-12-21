import { codecFor } from './codecs';
import type { Codec } from './codecs/codec';
import { costReport, defaultAssumptions, type CostInput } from './cost';
import type { MetricsSink } from './metrics';
import type {
	CompressionConfig,
	CostAssumptions,
	CostEstimateRequest,
	CostReport,
	CountResult,
	ExecutionInfo,
	Flavour,
	IngestResult,
	OperationType,
	PatternQuery,
	ReconfigureResult,
	SearchRequest,
	SearchResult,
	StorageStatus,
} from './types';

const DEFAULT_SEARCH_LIMIT = 100;
const byteLength = (records: string[]) => records.reduce((sum, r) => sum + new TextEncoder().encode(r).byteLength, 0);

/** All backend logic, independent of HTTP framework and runtime. One record store, kept in RAM. */
export class StorageService {
	private codec: Codec = codecFor({ mode: 'none' });
	private stored: unknown = this.codec.encode([]);
	private recordCount = 0;
	private rawBytes = 0;
	private updatedAt = new Date().toISOString();
	private searchDurationsMs: number[] = [];
	private assumptions: CostAssumptions = defaultAssumptions;

	constructor(
		private readonly flavour: Flavour,
		private readonly emit: MetricsSink,
	) {}

	status(): StorageStatus {
		const storedSizeBytes = this.codec.storedBytes(this.stored);
		return {
			configuration: this.codec.configuration,
			recordCount: this.recordCount,
			rawSizeBytes: this.rawBytes,
			storedSizeBytes,
			compressionRatio: storedSizeBytes > 0 ? this.rawBytes / storedSizeBytes : undefined,
			reservedTemporaryBytes: this.codec.requiresDecompressionForSearch ? this.rawBytes : 0,
			updatedAt: this.updatedAt,
		};
	}

	configuration(): CompressionConfig {
		return this.codec.configuration;
	}

	reconfigure(config: CompressionConfig): ReconfigureResult {
		const next = codecFor(config);
		const execution = this.measure('reconfigure', () => {
			const records = this.codec.decode(this.stored);
			this.stored = next.encode(records);
			this.codec = next;
			this.searchDurationsMs = [];
			return { decompressionRequired: true, peakTemporaryMemoryBytes: this.rawBytes, strategy: 'decode-then-encode' };
		});
		return { status: this.status(), execution };
	}

	ingest(records: string[]): IngestResult {
		// TODO: 413 if the resulting size exceeds a memory limit; codecs could support appending instead of re-encoding
		const execution = this.measure('ingest', () => {
			const all = [...this.codec.decode(this.stored), ...records];
			this.stored = this.codec.encode(all);
			this.recordCount = all.length;
			this.rawBytes = byteLength(all);
			return { decompressionRequired: this.codec.requiresDecompressionForSearch, peakTemporaryMemoryBytes: this.rawBytes };
		});
		return { ingestedRecords: records.length, rawBytes: this.rawBytes, storedBytes: this.codec.storedBytes(this.stored), execution };
	}

	clear(): void {
		this.stored = this.codec.encode([]);
		this.recordCount = 0;
		this.rawBytes = 0;
		this.searchDurationsMs = [];
		this.updatedAt = new Date().toISOString();
	}

	search(req: SearchRequest): SearchResult {
		const limit = req.limit ?? DEFAULT_SEARCH_LIMIT;
		let result = { matchCount: 0, matches: [] as SearchResult['matches'] };
		const execution = this.measure('search', () => {
			const r = this.codec.search(this.stored, req, limit);
			result = r;
			return { decompressionRequired: r.decompressionRequired, peakTemporaryMemoryBytes: r.peakTemporaryMemoryBytes };
		});
		this.searchDurationsMs.push(execution.durationMs);
		return {
			pattern: req.pattern,
			patternType: req.patternType ?? 'substring',
			matchCount: result.matchCount,
			matches: result.matches,
			truncated: result.matchCount > result.matches.length,
			execution,
		};
	}

	count(query: PatternQuery): CountResult {
		let matchCount = 0;
		const execution = this.measure('count', () => {
			const r = this.codec.search(this.stored, query, 0);
			matchCount = r.matchCount;
			return { decompressionRequired: r.decompressionRequired, peakTemporaryMemoryBytes: r.peakTemporaryMemoryBytes };
		});
		return { matchCount, execution };
	}

	getAssumptions(): CostAssumptions {
		return this.assumptions;
	}

	setAssumptions(a: CostAssumptions): CostAssumptions {
		this.assumptions = a;
		return a;
	}

	cost(overrides: Partial<CostAssumptions>): CostReport {
		const s = this.status();
		const input: CostInput = {
			configuration: s.configuration,
			rawBytes: s.rawSizeBytes,
			storedBytes: s.storedSizeBytes,
			reservedTemporaryBytes: s.reservedTemporaryBytes,
			avgSearchDurationMs: average(this.searchDurationsMs),
		};
		return costReport([input], { ...this.assumptions, ...overrides });
	}

	/** What-if: encodes the current records with each configuration, without changing the store. */
	estimate(req: CostEstimateRequest): CostReport {
		const records = this.codec.decode(this.stored);
		// TODO: scale to req.rawSizeBytes; measure a sample search per configuration
		const inputs = req.configurations.map((config: any): CostInput => {
			const codec = codecFor(config);
			return {
				configuration: codec.configuration,
				rawBytes: this.rawBytes,
				storedBytes: codec.storedBytes(codec.encode(records)),
				reservedTemporaryBytes: codec.requiresDecompressionForSearch ? this.rawBytes : 0,
			};
		});
		return costReport(inputs, req.assumptions ?? this.assumptions);
	}

	/** Runs fn, measures its duration and emits a metric event. */
	private measure(operation: OperationType, fn: () => Omit<ExecutionInfo, 'durationMs'>): ExecutionInfo {
		const start = performance.now();
		const info = fn();
		const execution: ExecutionInfo = { durationMs: performance.now() - start, ...info };
		const timestamp = new Date().toISOString();
		if (operation === 'ingest' || operation === 'reconfigure') this.updatedAt = timestamp;
		this.emit({
			timestamp,
			operation,
			flavour: this.flavour,
			configuration: this.codec.configuration,
			rawBytes: this.rawBytes,
			storedBytes: this.codec.storedBytes(this.stored),
			execution,
		});
		return execution;
	}
}

function average(values: number[]): number | undefined {
	return values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
}
