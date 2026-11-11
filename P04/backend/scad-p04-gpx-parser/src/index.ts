import { gpx } from '@tmcw/togeojson';
import { Document, DOMParser } from '@xmldom/xmldom';
import haversine from 'haversine-distance';
import { AwsClient } from 'aws4fetch';

interface Env {
	R2_ACCOUNT_ID: string; // account ID of the bucket owner
	R2_BUCKET: string;
	R2_ACCESS_KEY_ID: string;
	R2_SECRET_ACCESS_KEY: string;
}

interface ParseRequest {
	key?: unknown;
	startTime?: unknown;
	paceKmh?: unknown;
}

interface ParseInput {
	key?: string;
	startTime: string;
	paceKmh: number;
}

interface Coordinate {
	lat: number;
	long: number;
	elevation: number | null;
}

interface TimedCoordinate extends Coordinate {
	time: string;
}

// Approximate bounding box for Switzerland
const SWITZERLAND_BOUNDS = {
	minLat: 45.862684,
	maxLat: 47.8085,
	minLong: 5.788544,
	maxLong: 10.796466,
};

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

async function parseRequestPayload(request: Request): Promise<ParseInput | Response> {
	try {
		const payload: unknown = await request.json();
		const { key, startTime, paceKmh } = payload && typeof payload === 'object' ? (payload as ParseRequest) : {};

		if (typeof key !== 'string' || key.length === 0) {
			return jsonResponse({ error: 'A non-empty R2 object key is required.' }, 400);
		}

		if (typeof startTime !== 'string' || Number.isNaN(Date.parse(startTime + 'Z'))) {
			return jsonResponse({ error: '"startTime" must be a date like 2026-11-11T08:00.' }, 400);
		}

		if (typeof paceKmh !== 'number' || !(paceKmh > 0)) {
			return jsonResponse({ error: '"paceKmh" must be a number greater than 0.' }, 400);
		}

		return { key, startTime, paceKmh };
	} catch {
		return jsonResponse({ error: 'The request body must be JSON.' }, 400);
	}
}

function createR2Client(env: Env): AwsClient {
	return new AwsClient({
		accessKeyId: env.R2_ACCESS_KEY_ID,
		secretAccessKey: env.R2_SECRET_ACCESS_KEY,
		service: 's3',
		region: 'auto'
	});
}

function createObjectUrl(key: string, env: Env): string {
	const encodedKey = key.split('/').map(encodeURIComponent).join('/');
	return `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET}/${encodedKey}`;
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

function extractCoordinates(value: unknown): Coordinate[] {
	if (!Array.isArray(value)) {
		return [];
	}

	if (typeof value[0] === 'number' && typeof value[1] === 'number') {
		return [{
			lat: value[1],
			long: value[0],
			elevation: typeof value[2] === 'number' ? value[2] : null
		}];
	}

	return value.flatMap(extractCoordinates);
}

function validateCoordinates(coordinates: Coordinate[]): Response | null {
	if (coordinates.length === 0) {
		return jsonResponse({ valid: false, error: 'No coordinates found in the file.' }, 400);
	}

	for (let i = 0; i < coordinates.length; i++) {
		const coordinate = coordinates[i];

		if (!Number.isFinite(coordinate.lat) || coordinate.lat < -90 || coordinate.lat > 90) {
			return jsonResponse({ valid: false, error: `Entry ${i}: "lat" must be a number between -90 and 90.` }, 400);
		}
		if (!Number.isFinite(coordinate.long) || coordinate.long < -180 || coordinate.long > 180) {
			return jsonResponse({ valid: false, error: `Entry ${i}: "long" must be a number between -180 and 180.` }, 400);
		}
		if (coordinate.elevation !== null && !Number.isFinite(coordinate.elevation)) {
			return jsonResponse({ valid: false, error: `Entry ${i}: "elevation" must be a number.` }, 400);
		}

		// Check if coordinates are within Switzerland's bounding box
		if (
			coordinate.lat < SWITZERLAND_BOUNDS.minLat ||
			coordinate.lat > SWITZERLAND_BOUNDS.maxLat ||
			coordinate.long < SWITZERLAND_BOUNDS.minLong ||
			coordinate.long > SWITZERLAND_BOUNDS.maxLong
		) {
			return jsonResponse({
				valid: false,
				error: `Entry ${i}: Coordinate (${coordinate.lat}, ${coordinate.long}) is outside Switzerland.`
			}, 400);
		}
	}
	return null;
}

function addTimestamps(coordinates: Coordinate[], startTime: string, paceKmh: number): TimedCoordinate[] {
	const metersPerSecond = (paceKmh * 1000) / 3600;
	let ms = Date.parse(startTime + 'Z');

	return coordinates.map((coordinate, i) => {
		if (i > 0) {
			const previous = coordinates[i - 1];
			const meters = haversine(
				{ lat: previous.lat, lon: previous.long },
				{ lat: coordinate.lat, lon: coordinate.long }
			);
			const seconds = Math.max(1, meters / metersPerSecond); // less than 1 second -> 1 second
			ms += seconds * 1000;
		}
		return { ...coordinate, time: new Date(ms).toISOString().slice(0, 19) };
	});
}

async function loadGpxText(input: ParseInput, env: Env): Promise<string | Response> {
	let fileResponse: Response;

	try {
		const r2 = createR2Client(env);
		fileResponse = await r2.fetch(createObjectUrl(input.key!, env));
	} catch {
		return jsonResponse({ error: 'The GPX file could not be retrieved.' }, 502);
	}

	if (fileResponse.status === 404) {
		return jsonResponse({ error: 'The requested GPX file was not found.' }, 404);
	}

	if (!fileResponse.ok) {
		console.error(`R2 request failed with status ${fileResponse.status}`);
		return jsonResponse({ error: 'The GPX file could not be retrieved.' }, 502);
	}

	return fileResponse.text();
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

		const xmlTextResult = await loadGpxText(payloadResult, env);
		if (xmlTextResult instanceof Response) {
			return xmlTextResult;
		}

		try {
			const xmlText = xmlTextResult;

			const parser = new DOMParser();
			const doc = parser.parseFromString(xmlText, 'text/xml');

			if (!isValidGpx(doc)) {
				return jsonResponse({ error: 'The uploaded file is not a valid GPX file.' }, 400);
			}

			const geoJson = gpx(doc);
			const coordinates = geoJson.features.flatMap((feature: { geometry: { coordinates: unknown; }; }) =>
				extractCoordinates(feature.geometry?.coordinates)
			);

			const validationError = validateCoordinates(coordinates);
			if (validationError) {
				return validationError;
			}

			const timedCoordinates = addTimestamps(coordinates, payloadResult.startTime, payloadResult.paceKmh);

			return jsonResponse({
				coordinates: timedCoordinates
			});
		} catch {
			return jsonResponse({ error: 'The uploaded file is not a valid GPX file.' }, 400);
		}
	}
} satisfies ExportedHandler<Env>;
