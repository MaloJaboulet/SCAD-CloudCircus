/** Errors that map to an HTTP status (see app.ts onError). */
export class ApiError extends Error {
	constructor(
		readonly status: 400 | 413 | 422 | 501,
		readonly title: string,
		detail?: string,
	) {
		super(detail ?? title);
	}
}

export const badRequest = (detail: string) => new ApiError(400, 'Bad Request', detail);
export const unprocessable = (detail: string) => new ApiError(422, 'Unprocessable Entity', detail);
export const notImplemented = (detail: string) => new ApiError(501, 'Not Implemented', detail);
