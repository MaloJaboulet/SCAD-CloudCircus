import type { Flavour } from './core/types';

/**
 * T4 switching logic: decides which flavour handles a request.
 * Only used by the container flavour, and only if WASM_URL is set.
 * TODO: real rule, e.g. small payloads / fm-index -> wasm, everything else -> container
 */
export function chooseFlavour(_req: Request): Flavour {
	return 'container';
}
