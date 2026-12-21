import type { CompressionConfig, CostAssumptions, CostItem, CostReport } from './types';

const BYTES_PER_GB = 1e9;
const DAYS_PER_MONTH = 30;
const MS_PER_HOUR = 3_600_000;

// TODO: real Cloud Run prices for europe-west6 (Zurich), fill in pricingSource
export const defaultAssumptions: CostAssumptions = {
	currency: 'CHF',
	region: 'zurich',
	storageDurationDays: 30,
	searchesPerDay: 5,
	ramPricePerGbMonth: 0,
	cpuPricePerVcpuHour: 0,
};

export interface CostInput {
	configuration: CompressionConfig;
	rawBytes: number;
	storedBytes: number;
	reservedTemporaryBytes: number;
	avgSearchDurationMs?: number;
}

export function costItem(input: CostInput, a: CostAssumptions): CostItem {
	const peakMemoryBytes = input.storedBytes + input.reservedTemporaryBytes;
	const memoryCost = (peakMemoryBytes / BYTES_PER_GB) * a.ramPricePerGbMonth * (a.storageDurationDays / DAYS_PER_MONTH);
	const searchHours = ((input.avgSearchDurationMs ?? 0) / MS_PER_HOUR) * a.searchesPerDay * a.storageDurationDays;
	const computeCost = searchHours * a.cpuPricePerVcpuHour;
	return {
		configuration: input.configuration,
		storedBytes: input.storedBytes,
		reservedTemporaryBytes: input.reservedTemporaryBytes,
		peakMemoryBytes,
		compressionRatio: input.storedBytes > 0 ? input.rawBytes / input.storedBytes : undefined,
		avgSearchDurationMs: input.avgSearchDurationMs,
		memoryCost,
		computeCost,
		totalCost: memoryCost + computeCost,
	};
}

export function costReport(inputs: CostInput[], a: CostAssumptions): CostReport {
	const items = inputs.map((i) => costItem(i, a));
	const cheapestIndex = items.reduce((best, item, i) => (item.totalCost < items[best].totalCost ? i : best), 0);
	return { currency: a.currency, assumptions: a, items, cheapestIndex: items.length ? cheapestIndex : undefined };
}
