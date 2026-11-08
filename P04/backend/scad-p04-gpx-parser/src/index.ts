import { gpx } from '@tmcw/togeojson';
import { Document, DOMParser } from '@xmldom/xmldom';

interface Env {
	GPX_STORAGE_URL: string;
	GPX_STORAGE_TOKEN: string;
}

interface ParseRequest {
	key?: unknown;
}

interface ValidatedParseRequest {
	key: string;
}

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8' }
	});
}

function validateMethod(request: Request): Response | undefined {
	if (request.method !== 'POST') {
		return jsonResponse({ error: 'Only POST requests are supported.' }, 405);
	}
}

async function parseRequestPayload(request: Request): Promise<ValidatedParseRequest | Response> {
	try {
		const payload: unknown = await request.json();
		const key = payload && typeof payload === 'object' ? (payload as ParseRequest).key : undefined;

		if (typeof key !== 'string' || key.length === 0) {
			return jsonResponse({ error: 'A non-empty R2 object key is required.' }, 400);
		}

		return { key };
	} catch {
		return jsonResponse({ error: 'The request body must be JSON.' }, 400);
	}
}

function createFileUrl(key: string, storageUrl: string): URL | Response {
	try {
		return new URL(key, `${storageUrl.replace(/\/+$/, '')}/`);
	} catch {
		return jsonResponse({ error: 'The configured GPX storage URL is invalid.' }, 500);
	}
}

function isValidGpx(doc: Document): boolean {
	const root = doc.documentElement;
	if (!root || (root.localName || root.tagName).toLowerCase() !== 'gpx') {
		return false;
	}

	if (doc.getElementsByTagName('parsererror').length > 0) {
		return false;
	}

	const tracks = doc.getElementsByTagName('trk').length;
	const routes = doc.getElementsByTagName('rte').length;
	const waypoints = doc.getElementsByTagName('wpt').length;

	return tracks > 0 || routes > 0 || waypoints > 0;
}

function validateCoordinates(coordinates: string | any[]) {
	for (let i = 0; i < coordinates.length; i++) {
		const coordinate = coordinates[i];
		if (typeof coordinate.lat !== "number" || coordinate.lat < -90 || coordinate.lat > 90) {
			return jsonResponse({ valid: false, error: `Entry ${i}: "lat" must be a number between -90 and 90.` }, 400);
		}
		if (typeof coordinate.lon !== "number" || coordinate.lon < -180 || coordinate.lon > 180) {
			return jsonResponse({ valid: false, error: `Entry ${i}: "lon" must be a number between -180 and 180.` }, 400);
		}
	}
	return null;
}

export default {
	async fetch(request, env: Env): Promise<Response> {
		const methodError = validateMethod(request);
		if (methodError) {
			return methodError;
		}

		const payloadResult = await parseRequestPayload(request);
		if (payloadResult instanceof Response) {
			return payloadResult;
		}

		const fileUrlResult = createFileUrl(payloadResult.key, env.GPX_STORAGE_URL);
		if (fileUrlResult instanceof Response) {
			return fileUrlResult;
		}

		const fileResponse = await fetch(fileUrlResult, {
			headers: { Authorization: `Bearer ${env.GPX_STORAGE_TOKEN}` }
		});

		if (fileResponse.status === 404) {
			return jsonResponse({ error: 'The requested GPX file was not found.' }, 404);
		}

		if (!fileResponse.ok) {
			return jsonResponse({ error: 'The GPX file could not be retrieved.' }, 502);
		}

		try {
			const xmlText = await fileResponse.text();

			const parser = new DOMParser();
			const doc = parser.parseFromString(xmlText, 'text/xml');

			if (!isValidGpx(doc)) {
				return jsonResponse({ valid: false, error: 'The uploaded file is not a valid GPX file.' }, 400);
			}

			const geoJson = gpx(doc);
			const coordinates = geoJson.features.map((feature: {
				geometry: { coordinates: any; };
			}) => feature.geometry?.coordinates ?? null);

			const validationError = validateCoordinates(coordinates);
			if (validationError) {
				return validationError;
			}


			return jsonResponse({
				valid: true,
				tracks: doc.getElementsByTagName('trk').length,
				routes: doc.getElementsByTagName('rte').length,
				waypoints: doc.getElementsByTagName('wpt').length,
				features: geoJson.features.length,
				coordinates
			});
		} catch {
			return jsonResponse({ valid: false, error: 'The uploaded file is not a valid GPX file.' }, 400);
		}
	}
} satisfies ExportedHandler<Env>;
