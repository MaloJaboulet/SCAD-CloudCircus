import type { CompressionConfig, IngestResult, ReconfigureResult, StorageStatus } from '../types';

export class StorageService {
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

	ingest(records: string[]): IngestResult {
		this.records.push(...records);

		const encoder = new TextEncoder();
		const rawBytes = this.records.reduce((total, record) => total + encoder.encode(record).byteLength, 0);
		return {
			ingestedRecords: records.length,
			rawBytes,
			storedBytes: rawBytes,
			execution: {
				durationMs: 0,
				decompressionRequired: false,
				strategy: 'in-memory',
			},
		};
	}

	clear(): void {
		this.records = [];
	}
}
