import type { MetricsStore } from '../core/metrics';
import type { CompressionConfig, CostItem, Flavour, MetricEvent } from '../types';
import { configurationKey, type StorageService } from './storageservice';

interface Profile {
	rawSizeBytes: number;
	storedSizeBytes: number;
	reservedTemporaryBytes: number;
	avgSearchDurationMs: number;
}

function historicalProfile(events: MetricEvent[], target: number): Profile | undefined {
	const usable = events.filter(({ rawBytes, storedBytes, execution }) =>
		Number.isSafeInteger(rawBytes) && rawBytes > 0 && Number.isSafeInteger(storedBytes) && storedBytes > 0
		&& execution?.peakTemporaryMemoryBytes !== undefined
		&& Number.isSafeInteger(execution.peakTemporaryMemoryBytes) && execution.peakTemporaryMemoryBytes >= 0
		&& Number.isFinite(execution.durationMs) && execution.durationMs >= 0);
	if (!usable.length) return;
	const nearest = usable.reduce((a, b) => Math.abs(a.rawBytes - target) <= Math.abs(b.rawBytes - target) ? a : b);
	const group = usable.filter(event => event.rawBytes === nearest.rawBytes);
	return {
		rawSizeBytes: nearest.rawBytes,
		storedSizeBytes: group.reduce((sum, event) => sum + event.storedBytes, 0) / group.length,
		reservedTemporaryBytes: Math.max(...group.map(event => event.execution.peakTemporaryMemoryBytes ?? 0)),
		avgSearchDurationMs: group.reduce((sum, event) => sum + event.execution.durationMs, 0) / group.length,
	};
}

export async function estimateStorage(
	storage: StorageService, metrics: MetricsStore | undefined, flavour: Flavour,
	configurations: CompressionConfig[], requestedBytes?: number,
) {
	const unique = new Map(configurations.map(config => [configurationKey(config), config]));
	const target = requestedBytes ?? storage.getStatus().rawSizeBytes;
	const history = new Map<string, Profile>();
	if (target && metrics?.lookup) {
		const lookup = metrics.lookup.bind(metrics);
		await Promise.all(Array.from(unique, async ([key, config]) => {
			try {
				const profile = historicalProfile(await lookup(config, flavour, target), target);
				if (profile) history.set(key, profile);
			} catch (error) {
				console.warn('Cost metric lookup failed, using local fallback', error);
			}
		}));
	}
	// Another request may have ingested or cleared records during Firestore I/O.
	const liveBytes = storage.getStatus().rawSizeBytes;
	const rawSizeBytes = requestedBytes ?? liveBytes;
	const benchmarkStorage = storage.createBenchmarker();
	return configurations.map(configuration => {
		let profile = history.get(configurationKey(configuration));
		let estimationSource: CostItem['estimationSource'] = 'unavailable';
		if (profile && rawSizeBytes) {
			estimationSource = profile.rawSizeBytes === rawSizeBytes ? 'measured' : 'extrapolated';
		} else if (rawSizeBytes && liveBytes) {
			const benchmark = benchmarkStorage(configuration);
			if (benchmark.rawSizeBytes) {
				profile = benchmark;
				estimationSource = benchmark.sampled ? 'sample-benchmark' : 'benchmark';
			}
		}
		const scale = profile ? rawSizeBytes / profile.rawSizeBytes : 1;
		return {
			configuration, rawSizeBytes, estimationSource,
			storedSizeBytes: configuration.mode === 'none' || !profile ? rawSizeBytes : Math.ceil(profile.storedSizeBytes * scale),
			reservedTemporaryBytes: configuration.mode === 'conventional'
				? profile ? Math.ceil(profile.reservedTemporaryBytes * scale) : rawSizeBytes
				: 0,
			// FM-index lookup time is not proportional to the amount of indexed text.
			avgSearchDurationMs: profile && rawSizeBytes
				? profile.avgSearchDurationMs * (configuration.mode === 'searchable' ? 1 : scale) : undefined,
		};
	});
}
