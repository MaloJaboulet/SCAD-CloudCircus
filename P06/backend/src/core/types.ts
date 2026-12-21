// API types come from ../openapi.yaml via `npm run gen:types` (src/generated/api.d.ts, do not edit).
// This file only gives them short names and adds backend-internal types.
import type { components } from '../generated/api';

type Schemas = components['schemas'];

export type CompressionMode = Schemas['CompressionMode'];
export type OperationType = Schemas['OperationType'];
export type PatternType = Schemas['PatternType'];
export type Algorithm = Schemas['Algorithm'];
export type CompressionConfig = Schemas['CompressionConfig'];
export type ConfigurationOption = Schemas['ConfigurationOption'];
export type StorageStatus = Schemas['StorageStatus'];
export type ExecutionInfo = Schemas['ExecutionInfo'];
export type IngestResult = Schemas['IngestResult'];
export type ReconfigureResult = Schemas['ReconfigureResult'];
export type PatternQuery = Schemas['PatternQuery'];
export type SearchRequest = Schemas['SearchRequest'];
export type Match = Schemas['Match'];
export type SearchResult = Schemas['SearchResult'];
export type CountResult = Schemas['CountResult'];
export type CostAssumptions = Schemas['CostAssumptions'];
export type CostEstimateRequest = Schemas['CostEstimateRequest'];
export type CostItem = Schemas['CostItem'];
export type CostReport = Schemas['CostReport'];

// ---- Backend-internal (not part of the public API) ----

export type Flavour = 'container' | 'wasm';

/** Event sent to the metrics service */
export interface MetricEvent {
	timestamp: string;
	operation: OperationType;
	flavour: Flavour;
	configuration: CompressionConfig;
	rawBytes: number;
	storedBytes: number;
	execution: ExecutionInfo;
}
