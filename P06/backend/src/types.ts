// Short names for the types generated from ../openapi.yaml by openapi-typescript.
// Do not edit src/generated/api.d.ts by hand: run `npm run gen:types` instead.
import type { components, operations } from './generated/api';

type Schemas = components['schemas'];

export type Problem = Schemas['Problem'];
export type Health = Schemas['Health'];
export type CompressionMode = Schemas['CompressionMode'];
export type OperationType = Schemas['OperationType'];
export type PatternType = Schemas['PatternType'];
export type Algorithm = Schemas['Algorithm'];
export type CompressionConfig = Schemas['CompressionConfig'];
export type ConfigurationOption = Schemas['ConfigurationOption'];
export type StorageStatus = Schemas['StorageStatus'];
export type IngestRequest = Schemas['IngestRequest'];
export type IngestResult = Schemas['IngestResult'];
export type ExecutionInfo = Schemas['ExecutionInfo'];
export type ReconfigureResult = Schemas['ReconfigureResult'];
export type PatternQuery = Schemas['PatternQuery'];
export type SearchRequest = Schemas['SearchRequest'];
export type SearchResult = Schemas['SearchResult'];
export type Match = Schemas['Match'];
export type CountResult = Schemas['CountResult'];
export type CostAssumptions = Schemas['CostAssumptions'];
export type CostEstimateRequest = Schemas['CostEstimateRequest'];
export type CostItem = Schemas['CostItem'];
export type CostReport = Schemas['CostReport'];
export type MetricsAggregate = Schemas['MetricsAggregate'];
export type MetricGroup = Schemas['MetricGroup'];

export type Flavour = 'container' | 'wasm';

export interface MetricEvent {
	timestamp: string;
	operation: OperationType;
	flavour: Flavour;
	configuration: CompressionConfig;
	rawBytes: number;
	storedBytes: number;
	execution: ExecutionInfo;
}

/** Every operationId in the spec, e.g. 'ingestRecords'. */
export type OperationId = keyof operations;

/** JSON request body of an operation, e.g. RequestBody<'ingestRecords'> = IngestRequest. */
export type RequestBody<Op extends OperationId> = operations[Op] extends {
	requestBody: { content: { 'application/json': infer B } };
}
	? B
	: never;

/** Query parameters of an operation, e.g. QueryParams<'getCost'>. */
export type QueryParams<Op extends OperationId> = NonNullable<operations[Op]['parameters']['query']>;

/** JSON body of one response of an operation, e.g. JsonResponse<'search', 200> = SearchResult. */
export type JsonResponse<Op extends OperationId, Status extends keyof operations[Op]['responses']> =
	operations[Op]['responses'][Status] extends { content: { 'application/json': infer B } } ? B : never;
