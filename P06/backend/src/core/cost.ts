import type { CostAssumptions, CostEstimate, Measurement } from './types';

export const defaultAssumptions: CostAssumptions = { months: 1, searchesPerDay: 5 };

// TODO: real Cloud Run prices for europe-west6 (Zurich), with source link
const PRICES = {
	chfPerGiBSecond: 0,
	chfPerVcpuSecond: 0,
};

/** Rough monthly cost of keeping a dataset in RAM and searching it. */
export function estimateCost(stored: Measurement, search: Measurement | undefined, a = defaultAssumptions): CostEstimate {
	const DAYS_PER_MONTH = 30;
	const HOURS_PER_DAY = 24;
	const SECONDS_PER_HOUR = 3600;
	const KIB = 1024;
	const MILLISECONDS_PER_SECOND = 1000;
	const seconds = a.months * DAYS_PER_MONTH * HOURS_PER_DAY * SECONDS_PER_HOUR;
	const bytesPerGib = KIB ** 3;
	const gib = (stored.storedBytes + (search?.peakExtraBytes ?? 0)) / bytesPerGib;
	const searchSeconds = ((search?.durationMs ?? 0) / MILLISECONDS_PER_SECOND) * a.searchesPerDay * DAYS_PER_MONTH * a.months;
	return {
		chfPerMonth: gib * seconds * PRICES.chfPerGiBSecond + searchSeconds * PRICES.chfPerVcpuSecond,
		assumptions: a,
	};
}
