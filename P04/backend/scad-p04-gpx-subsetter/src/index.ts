const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 1_000;

export interface WeatherCoordinate {
	latitude: number;
	longitude: number;
}

function isCoordinate(value: unknown): value is [number, number] {
	return Array.isArray(value)
		&& value.length >= 2
		&& typeof value[0] === 'number'
		&& Number.isFinite(value[0])
		&& typeof value[1] === 'number'
		&& Number.isFinite(value[1])
		&& value[0] >= -180
		&& value[0] <= 180
		&& value[1] >= -90
		&& value[1] <= 90;
}

function findCoordinates(value: unknown): [number, number][] {
	if (isCoordinate(value)) return [value];
	if (Array.isArray(value)) return value.flatMap(findCoordinates);
	if (value === null || typeof value !== 'object') return [];

	const object = value as Record<string, unknown>;
	if ('coordinates' in object) return findCoordinates(object.coordinates);
	if ('geoJson' in object) return findCoordinates(object.geoJson);
	if ('features' in object) return findCoordinates(object.features);
	if ('geometry' in object) return findCoordinates(object.geometry);
	return [];
}

function deduplicate(points: WeatherCoordinate[]): WeatherCoordinate[] {
	const seen = new Set<string>();
	return points.filter((point) => {
		const key = `${point.latitude},${point.longitude}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

/**
 * Selects evenly distributed route points for a weather API query.
 * The first and last route points are always retained.
 */
export function subsetCoordinates(input: unknown, limit = DEFAULT_LIMIT): WeatherCoordinate[] {
	if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
		throw new Error(`limit must be an integer between 1 and ${MAX_LIMIT}`);
	}

	const points = deduplicate(
		findCoordinates(input).map(([longitude, latitude]) => ({ latitude, longitude }))
	);
	if (points.length <= limit) return points;
	if (limit === 1) return [points[0]];

	const result: WeatherCoordinate[] = [];
	for (let index = 0; index < limit; index++) {
		const sourceIndex = Math.round(index * (points.length - 1) / (limit - 1));
		result.push(points[sourceIndex]);
	}
	return result;
}

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8' }
	});
}

export default {
	async fetch(request): Promise<Response> {
		if (request.method !== 'POST') {
			return jsonResponse({ error: 'Use POST with a JSON body.' }, 405);
		}

		try {
			const input: unknown = await request.json();
			const limit = Number(new URL(request.url).searchParams.get('limit') ?? DEFAULT_LIMIT);
			return jsonResponse({ coordinates: subsetCoordinates(input, limit) });
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Invalid JSON body.';
			return jsonResponse({ error: message }, 400);
		}
	}
} satisfies ExportedHandler<Env>;
