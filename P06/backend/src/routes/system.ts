import { Hono } from 'hono';
import { notImplemented } from '../problem';
import type { Health } from '../types';

export const APP_VERSION = '1.0.0';

export const system = new Hono();

// GET /health (getHealth): no API key. Used by the WASM proxy to see if the Docker backend is up.
system.get('/health', (c) => c.json<Health>({ status: 'UP', version: APP_VERSION }));

// GET /status (getStatus)
// TODO: return JsonResponse<'getStatus', 200> (StorageStatus) with the current configuration and sizes.
system.get('/status', notImplemented('getStatus'));
