import { getCodec } from './codecs';
import type { Codec } from './codecs/codec';
import { estimateCost } from './cost';
import type { MetricsSink } from './metrics';
import type { CostEstimate, DatasetInfo, Flavour, Measurement, SearchQuery, SearchResult } from './types';

interface Dataset extends DatasetInfo {
	codec: Codec;
	stored: unknown;
	lastSearch?: Measurement;
}

export class UnknownCodecError extends Error {}

/** All backend logic, independent of HTTP framework and runtime. Data lives in RAM only. */
export class DatasetService {
	private readonly datasets = new Map<string, Dataset>();

	constructor(
		private readonly flavour: Flavour,
		private readonly emit: MetricsSink,
	) {}

	create(text: string, codecId: string): DatasetInfo {
		const codec = getCodec(codecId);
		if (!codec) throw new UnknownCodecError(codecId);
		const raw = new TextEncoder().encode(text);
		const start = performance.now();
		const stored = codec.compress(raw);
		const compression: Measurement = {
			rawBytes: raw.byteLength,
			storedBytes: codec.storedBytes(stored),
			peakExtraBytes: 0,
			durationMs: performance.now() - start,
		};
		const ds: Dataset = { id: crypto.randomUUID(), codecId, createdAt: new Date().toISOString(), compression, codec, stored };
		this.datasets.set(ds.id, ds);
		this.emit({ timestamp: ds.createdAt, operation: 'compress', datasetId: ds.id, codecId, flavour: this.flavour, measurement: compression });
		return toInfo(ds);
	}

	get(id: string): (DatasetInfo & { cost: CostEstimate }) | undefined {
		const ds = this.datasets.get(id);
		return ds && { ...toInfo(ds), cost: estimateCost(ds.compression, ds.lastSearch) };
	}

	delete(id: string): boolean {
		return this.datasets.delete(id);
	}

	search(id: string, query: SearchQuery): (SearchResult & { measurement: Measurement }) | undefined {
		const ds = this.datasets.get(id);
		if (!ds) return undefined;
		const start = performance.now();
		const result = ds.codec.search(ds.stored, query);
		const measurement: Measurement = {
			rawBytes: ds.compression.rawBytes,
			storedBytes: ds.compression.storedBytes,
			peakExtraBytes: ds.codec.searchExtraBytes(ds.stored),
			durationMs: performance.now() - start,
		};
		ds.lastSearch = measurement;
		this.emit({
			timestamp: new Date().toISOString(),
			operation: 'search',
			datasetId: id,
			codecId: ds.codecId,
			flavour: this.flavour,
			measurement,
			decompressed: result.decompressed,
		});
		return { ...result, measurement };
	}
}

function toInfo({ id, codecId, createdAt, compression }: Dataset): DatasetInfo {
	return { id, codecId, createdAt, compression };
}
