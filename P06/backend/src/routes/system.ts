import { Hono } from 'hono';
import type { Health, StorageStatus } from '../types';
import type { StorageService } from '../util/storageservice';

export const APP_VERSION = '1.0.0';

export function createSystemRoutes(storage: StorageService) {
	const system = new Hono();

	// GET /health (getHealth): no API key. Used by the WASM proxy to see if the Docker backend is up.
	system.get('/health', (c) => c.json<Health>({ status: 'UP', version: APP_VERSION }));

	// GET /status (getStatus): current configuration and storage statistics.
	system.get('/status', (c) => c.json<StorageStatus>(storage.getStatus()));

	return system;
}
