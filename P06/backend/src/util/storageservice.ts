import type { IngestResult } from '../types';

export class StorageService {
	private records: string[] = [];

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
