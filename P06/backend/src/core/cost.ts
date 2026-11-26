import type { CostAssumptions, CostEstimate, Measurement } from './types';

export const defaultAssumptions: CostAssumptions = { months: 1, searchesPerDay: 5 };

// TODO: real Cloud Run prices for europe-west6 (Zurich), with source link
const PRICES = {
	chfPerGiBSecond: 0,
	chfPerVcpuSecond: 0,
};

/** Rough monthly cost of keeping a dataset in RAM and searching it. */
export function estimateCost(stored: Measurement, search: Measurement | undefined, a = defaultAssumptions): CostEstimate {
	const seconds = a.months * 30 * 24 * 3600;
	const gib = (stored.storedBytes + (search?.peakExtraBytes ?? 0)) / 1024 ** 3;
	const searchSeconds = ((search?.durationMs ?? 0) / 1000) * a.searchesPerDay * 30 * a.months;
	return {
		chfPerMonth: gib * seconds * PRICES.chfPerGiBSecond + searchSeconds * PRICES.chfPerVcpuSecond,
		assumptions: a,
	};
}
