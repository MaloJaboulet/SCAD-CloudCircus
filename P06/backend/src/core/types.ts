// Shared types = the contract. Keep in sync with the OpenAPI spec.

export type Flavour = 'container' | 'wasm';

export type SearchMode = 'substring' | 'regex';

export interface SearchQuery {
	pattern: string;
	mode: SearchMode;
}

export interface SearchResult {
	count: number;
	/** false = searched directly on the compressed data */
	decompressed: boolean;
}

export interface Measurement {
	rawBytes: number;
	storedBytes: number;
	/** Extra RAM needed temporarily, e.g. the decompression buffer */
	peakExtraBytes: number;
	durationMs: number;
}

export interface DatasetInfo {
	id: string;
	codecId: string;
	createdAt: string;
	compression: Measurement;
}

export interface CostEstimate {
	chfPerMonth: number;
	assumptions: CostAssumptions;
}

export interface CostAssumptions {
	months: number;
	searchesPerDay: number;
}

export interface MetricEvent {
	timestamp: string;
	operation: 'compress' | 'search';
	datasetId: string;
	codecId: string;
	flavour: Flavour;
	measurement: Measurement;
	decompressed?: boolean;
}
