import type { CompressionConfig, IngestResult, ReconfigureResult, StorageStatus, Match, SearchResult, CountResult, ExecutionInfo } from '../types';
import { FmIndex } from '../search/fm-index';

/** Keeps all records in RAM: as plain strings, or compressed and searchable. */
export class StorageService {
	private searchable = false;
	/** Used when searchable is off. */
	private records: string[] = [];
	/** Used when searchable is on: one index per ingest, so existing data is not compressed again. */
	private indexes: FmIndex[] = [];
	private rawBytes = 0;
	private records: string[] = [];
	private configuration: CompressionConfig = { mode: 'none' };

	getConfiguration(): CompressionConfig {
		return this.configuration;
	}

	getStatus(): StorageStatus {
		const encoder = new TextEncoder();
		const rawSizeBytes = this.records.reduce((total, record) => total + encoder.encode(record).byteLength, 0);
		return {
			configuration: this.configuration,
			recordCount: this.records.length,
			rawSizeBytes,
			storedSizeBytes: rawSizeBytes,
			reservedTemporaryBytes: 0,
		};
	}

	reconfigure(configuration: CompressionConfig): ReconfigureResult {
		this.configuration = configuration;

		return {
			status: this.getStatus(),
			execution: {
				durationMs: 0,
				decompressionRequired: false,
				peakTemporaryMemoryBytes: 0,
				strategy: 'in-memory',
			},
		};
	}

	get isSearchable(): boolean {
		return this.searchable;
	}

	/** Switches searchable compression on or off and converts the stored records. Meant for PUT /configuration. */
	setSearchable(searchable: boolean): void {
		if (searchable === this.searchable) return;
		if (searchable) {
			this.indexes = this.records.length > 0 ? [new FmIndex(this.records)] : [];
			this.records = [];
		} else {
			this.records = this.indexes.flatMap((index) => index.toRecords());
			this.indexes = [];
		}
		this.searchable = searchable;
	}

	ingest(records: string[]): IngestResult {
		const start = performance.now();
		if (this.searchable) this.indexes.push(new FmIndex(records));
		else this.records = this.records.concat(records);
		const durationMs = performance.now() - start;

		const encoder = new TextEncoder();
		this.rawBytes += records.reduce((total, record) => total + encoder.encode(record).byteLength, 0);
		return {
			ingestedRecords: records.length,
			rawBytes: this.rawBytes,
			storedBytes: this.storedBytes(),
			execution: {
				durationMs,
				decompressionRequired: false,
				strategy: this.searchable ? 'build-fm-index' : 'in-memory',
			},
		};
	}

	/** Substring search on the compressed data. Only available when searchable is on. */
	search(pattern: string, limit: number, caseSensitive: boolean): SearchResult {
		const start = performance.now();
		const matchCount = this.countInIndexes(pattern, caseSensitive);
		const matches: Match[] = [];
		let firstRecordId = 0;
		for (const index of this.indexes) {
			if (matches.length >= limit) break;
			for (const match of index.find(pattern, limit - matches.length, caseSensitive)) {
				matches.push({ ...match, recordId: match.recordId + firstRecordId });
			}
			firstRecordId += index.recordCount;
		}
		return {
			pattern,
			patternType: 'substring',
			matchCount,
			matches,
			truncated: matchCount > matches.length,
			execution: directExecution(start),
		};
	}

	/** Counts matches on the compressed data. Only available when searchable is on. */
	count(pattern: string, caseSensitive: boolean): CountResult {
		const start = performance.now();
		const matchCount = this.countInIndexes(pattern, caseSensitive);
		return { matchCount, execution: directExecution(start) };
	}

	clear(): void {
		this.records = [];
		this.indexes = [];
		this.rawBytes = 0;
	}

	private countInIndexes(pattern: string, caseSensitive: boolean): number {
		return this.indexes.reduce((sum, index) => sum + index.count(pattern, caseSensitive), 0);
	}

	private storedBytes(): number {
		return this.searchable ? this.indexes.reduce((sum, index) => sum + index.storedBytes, 0) : this.rawBytes;
	}
}

function directExecution(start: number): ExecutionInfo {
	return {
		durationMs: performance.now() - start,
		decompressionRequired: false,
		peakTemporaryMemoryBytes: 0,
		strategy: 'direct-on-compressed',
	};
}
