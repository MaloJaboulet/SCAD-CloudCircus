import { Hono, type Context } from 'hono';
import { problem } from '../problem';
import type { CostAssumptions, CostEstimateRequest, CostItem, CostReport, StorageStatus } from '../types';
import type { StorageService } from '../util/storageservice';
import { isCompressionConfig, isSupportedConfiguration } from './configuration';

const BYTES_PER_GB = 1_000_000_000;
const BYTES_PER_GIB = 2 ** 30;
const DAYS_PER_MONTH = 30;
const SECONDS_PER_HOUR = 3_600;
const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR;
const CHF_PER_USD = 0.865;
const USD_PER_GIB_SECOND = 0.0000024;
const USD_PER_VCPU_SECOND = 0.0000216;
const COST_ASSUMPTIONS_KEY = 'cost:assumptions';

export interface CostAssumptionsState {
	get(key: string): string | null | undefined;
	set(key: string, value: string): void;
}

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

export function createCostRoutes(
	storage: StorageService,
	getAverageSearchDurationMs: () => number | undefined,
	state: CostAssumptionsState = new Map<string, string>(),
) {
	const cost = new Hono();
	const getAssumptions = (): CostAssumptions => {
		const stored = state.get(COST_ASSUMPTIONS_KEY);
		return stored == null ? defaultAssumptions : JSON.parse(stored);
	};

	cost.get('/cost', (c) => {
		const stored = getAssumptions();
		const storageDurationDays = readNumber(c.req.query('storageDurationDays'), stored.storageDurationDays);
		if (!Number.isSafeInteger(storageDurationDays) || storageDurationDays < 1) {
			return problem(c, 400, 'Bad Request', 'storageDurationDays must be a positive integer.');
		}
		const searchesPerDay = readNumber(c.req.query('searchesPerDay'), stored.searchesPerDay);
		if (!Number.isFinite(searchesPerDay) || searchesPerDay < 0) {
			return problem(c, 400, 'Bad Request', 'searchesPerDay must be a finite non-negative number.');
		}

		const assumptions = { ...stored, storageDurationDays, searchesPerDay };
		return sendReport(c, assumptions, [costItem(assumptions, storage.getStatus(), getAverageSearchDurationMs())]);
	});

	cost.get('/cost/assumptions', (c) => c.json<CostAssumptions>(getAssumptions()));

	cost.put('/cost/assumptions', async (c) => {
		const body = await c.req.json<unknown>().catch(() => undefined);
		if (!isCostAssumptions(body)) {
			return problem(c, 400, 'Bad Request', 'Request body must contain valid pricing and usage assumptions.');
		}
		state.set(COST_ASSUMPTIONS_KEY, JSON.stringify(body));
		return c.json<CostAssumptions>(body);
	});

	cost.post('/cost/estimate', async (c) => {
		const body = await c.req.json<unknown>().catch(() => undefined);
		if (!isCostEstimateRequest(body)) {
			return problem(c, 400, 'Bad Request', 'Request body must contain configurations and only valid estimate options.');
		}
		const { configurations } = body;
		if (configurations.some((configuration) => !isSupportedConfiguration(configuration)
			|| (configuration.mode === 'conventional' && !storage.supportsConventional))) {
			return problem(c, 422, 'Unprocessable Entity', 'A requested compression configuration is not supported by this backend.');
		}

		const assumptions = body.assumptions ?? getAssumptions();
		const currentRawBytes = storage.getStatus().rawSizeBytes;
		const rawSizeBytes = body.rawSizeBytes ?? currentRawBytes;
		const hypothetical = body.rawSizeBytes !== undefined;
		const hasSample = !hypothetical || (rawSizeBytes > 0 && currentRawBytes > 0);
		const measurements = hasSample ? storage.measureStorage(configurations) : undefined;
		const scale = hypothetical && hasSample ? rawSizeBytes / currentRawBytes : 1;
		const avgSearchDurationMs = getAverageSearchDurationMs();
		const items = configurations.map((configuration, index) => {
			const measurement = measurements?.[index];
			const storedSizeBytes = configuration.mode !== 'none' && measurement ? Math.ceil(measurement.storedSizeBytes * scale) : rawSizeBytes;
			const reservedTemporaryBytes = measurement
				? Math.ceil(measurement.reservedTemporaryBytes * scale)
				: configuration.mode === 'conventional' ? rawSizeBytes : 0;
			const searchDuration = measurement?.active && rawSizeBytes === currentRawBytes ? avgSearchDurationMs : undefined;
			return costItem(assumptions, { configuration, rawSizeBytes, storedSizeBytes, reservedTemporaryBytes }, searchDuration);
		});
		return sendReport(c, assumptions, items);
	});

	return cost;
}

function costItem(
	assumptions: CostAssumptions,
	{ configuration, rawSizeBytes, storedSizeBytes, reservedTemporaryBytes }: Omit<StorageStatus, 'recordCount'>,
	avgSearchDurationMs: number | undefined,
): CostItem {
	const { storageDurationDays, searchesPerDay, ramPricePerGbMonth, cpuPricePerVcpuHour } = assumptions;
	const peakMemoryBytes = storedSizeBytes + reservedTemporaryBytes;
	const memoryCost = (peakMemoryBytes / BYTES_PER_GB) * ramPricePerGbMonth * (storageDurationDays / DAYS_PER_MONTH);
	// Treat measured search time as time on one vCPU. Searches without samples contribute zero.
	const computeCost = ((avgSearchDurationMs ?? 0) / (1_000 * SECONDS_PER_HOUR)) * cpuPricePerVcpuHour * searchesPerDay * storageDurationDays;
	return {
		configuration,
		storedBytes: storedSizeBytes,
		reservedTemporaryBytes,
		peakMemoryBytes,
		compressionRatio: storedSizeBytes > 0 ? rawSizeBytes / storedSizeBytes : undefined,
		avgSearchDurationMs,
		memoryCost,
		computeCost,
		totalCost: memoryCost + computeCost,
	};
}

function sendReport(c: Context, assumptions: CostAssumptions, items: CostItem[]) {
	if (items.some(({ totalCost, peakMemoryBytes }) => !Number.isFinite(totalCost) || !Number.isSafeInteger(peakMemoryBytes))) {
		return problem(c, 400, 'Bad Request', 'The requested usage exceeds the supported cost range.');
	}
	const cheapestIndex = items.reduce((cheapest, item, index) => item.totalCost < items[cheapest].totalCost ? index : cheapest, 0);
	return c.json<CostReport>({ currency: assumptions.currency, assumptions, items, cheapestIndex });
}

function isCostAssumptions(body: unknown): body is CostAssumptions {
	if (!isObject(body)) return false;
	const { currency, region, storageDurationDays, searchesPerDay, ramPricePerGbMonth, cpuPricePerVcpuHour, pricingSource } = body;
	return typeof currency === 'string' && typeof region === 'string'
		&& isNonNegativeNumber(storageDurationDays) && Number.isSafeInteger(storageDurationDays) && storageDurationDays >= 1
		&& isNonNegativeNumber(searchesPerDay) && isNonNegativeNumber(ramPricePerGbMonth) && isNonNegativeNumber(cpuPricePerVcpuHour)
		&& (pricingSource === undefined || typeof pricingSource === 'string');
}

function isCostEstimateRequest(body: unknown): body is CostEstimateRequest {
	if (!isObject(body)) return false;
	const { configurations, rawSizeBytes, assumptions } = body;
	return Array.isArray(configurations) && configurations.length > 0 && configurations.every(isCompressionConfig)
		&& (rawSizeBytes === undefined || (isNonNegativeNumber(rawSizeBytes) && Number.isSafeInteger(rawSizeBytes)))
		&& (assumptions === undefined || isCostAssumptions(assumptions));
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function readNumber(value: string | undefined, fallback: number): number {
	if (value === undefined) return fallback;
	const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
	return decimal.test(value) ? Number(value) : NaN;
}
