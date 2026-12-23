import { Hono } from 'hono';
import { notImplemented, problem } from '../problem';
import type { CostAssumptions, CostItem, CostReport } from '../types';
import type { StorageService } from '../util/storageservice';

const BYTES_PER_GB = 1_000_000_000;
const BYTES_PER_GIB = 2 ** 30;
const DAYS_PER_MONTH = 30;
const SECONDS_PER_HOUR = 3_600;
const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR;
const CHF_PER_USD = 0.865;
const USD_PER_GIB_SECOND = 0.0000024;
const USD_PER_VCPU_SECOND = 0.0000216;

const defaultAssumptions: CostAssumptions = {
	currency: 'CHF',
	region: 'zurich',
	storageDurationDays: DAYS_PER_MONTH,
	searchesPerDay: 5,
	ramPricePerGbMonth: USD_PER_GIB_SECOND * (BYTES_PER_GB / BYTES_PER_GIB) * SECONDS_PER_DAY * DAYS_PER_MONTH * CHF_PER_USD,
	cpuPricePerVcpuHour: USD_PER_VCPU_SECOND * SECONDS_PER_HOUR * CHF_PER_USD,
	pricingSource: 'Google Cloud Run instance-based list prices for Zürich (europe-west6), https://cloud.google.com/run/pricing. '
		+ 'Converted at 0.865 CHF/USD (SNB, 2026-12-22), https://www.snb.ch/en/srv/current_interest_exchange_rates.',
};

export function createCostRoutes(storage: StorageService, getAverageSearchDurationMs: () => number | undefined) {
	const cost = new Hono();

	cost.get('/cost', (c) => {
		const storageDurationDays = readNumber(c.req.query('storageDurationDays'), defaultAssumptions.storageDurationDays);
		if (!Number.isSafeInteger(storageDurationDays) || storageDurationDays < 1) {
			return problem(c, 400, 'Bad Request', 'storageDurationDays must be a positive integer.');
		}
		const searchesPerDay = readNumber(c.req.query('searchesPerDay'), defaultAssumptions.searchesPerDay);
		if (!Number.isFinite(searchesPerDay) || searchesPerDay < 0) {
			return problem(c, 400, 'Bad Request', 'searchesPerDay must be a finite non-negative number.');
		}

		const assumptions = { ...defaultAssumptions, storageDurationDays, searchesPerDay };
		const { configuration, rawSizeBytes, storedSizeBytes, reservedTemporaryBytes } = storage.getStatus();
		const avgSearchDurationMs = getAverageSearchDurationMs();
		const peakMemoryBytes = storedSizeBytes + reservedTemporaryBytes;
		const memoryCost = (peakMemoryBytes / BYTES_PER_GB) * assumptions.ramPricePerGbMonth * (storageDurationDays / DAYS_PER_MONTH);
		// Treat measured search time as time on one vCPU. Searches without samples contribute zero.
		const computeCost = ((avgSearchDurationMs ?? 0) / (1_000 * SECONDS_PER_HOUR))
			* assumptions.cpuPricePerVcpuHour * searchesPerDay * storageDurationDays;
		const totalCost = memoryCost + computeCost;
		if (!Number.isFinite(totalCost)) {
			return problem(c, 400, 'Bad Request', 'The requested usage exceeds the supported cost range.');
		}
		const item: CostItem = {
			configuration,
			storedBytes: storedSizeBytes,
			reservedTemporaryBytes,
			peakMemoryBytes,
			compressionRatio: storedSizeBytes > 0 ? rawSizeBytes / storedSizeBytes : undefined,
			avgSearchDurationMs,
			memoryCost,
			computeCost,
			totalCost,
		};
		return c.json<CostReport>({ currency: assumptions.currency, assumptions, items: [item], cheapestIndex: 0 });
	});

	// TODO: return the stored CostAssumptions.
	cost.get('/cost/assumptions', notImplemented('getCostAssumptions'));
	// TODO: read RequestBody<'updateCostAssumptions'> (CostAssumptions), store and return it.
	cost.put('/cost/assumptions', notImplemented('updateCostAssumptions'));
	// TODO: return a CostReport with one CostItem per requested configuration.
	cost.post('/cost/estimate', notImplemented('estimateCosts'));

	return cost;
}

function readNumber(value: string | undefined, fallback: number): number {
	if (value === undefined) return fallback;
	const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
	return decimal.test(value) ? Number(value) : NaN;
}
