import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { OperationId, Problem } from './types';

/** Sends an RFC 7807 error as application/problem+json. */
export function problem(c: Context, status: ContentfulStatusCode, title: string, detail?: string) {
	const body: Problem = { type: 'about:blank', title, status, detail, instance: c.req.path };
	return c.body(JSON.stringify(body), status, { 'Content-Type': 'application/problem+json' });
}

/**
 * Placeholder handler for an endpoint that is not implemented yet.
 * The type parameter makes sure the operationId exists in openapi.yaml.
 */
export function notImplemented<Op extends OperationId>(operationId: Op) {
	return (c: Context) => problem(c, 501, 'Not Implemented', `Operation '${operationId}' is not implemented yet.`);
}
