import type { Context } from 'hono';
import type { BackendEnv } from './app';
import type { ExecutionInfo, OperationType } from './types';
import type { StorageService } from './util/storageservice';

/** Writes one metric event. A failed write is only logged, so the request is still answered. */
export async function recordMetrics(c: Context<BackendEnv>, storage: StorageService, operation: OperationType, execution: ExecutionInfo) {
	const { configuration, rawSizeBytes, storedSizeBytes } = storage.getStatus();
	try {
		const written = await c.var.writeMetrics({
			timestamp: new Date().toISOString(),
			operation,
			flavour: c.var.runtime === 'wasm' ? 'wasm' : 'container',
			configuration,
			rawBytes: rawSizeBytes,
			storedBytes: storedSizeBytes,
			execution,
		});
		if (written) c.header('X-Sample-Metric-Written', 'true');
	} catch (err) {
		console.error(`Could not write ${operation} metrics:`, err);
	}
}
