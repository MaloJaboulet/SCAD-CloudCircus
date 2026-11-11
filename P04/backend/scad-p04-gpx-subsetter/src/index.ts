const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 1_000;

export interface WeatherCoordinate {
	latitude: number;
	longitude: number;
}

interface GpxCoordinate {
	lat: number;
	long: number;
	elevation: number;
}

interface GpxInput {
	coordinates: GpxCoordinate[];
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
		(input as GpxInput).coordinates.map(({ lat, long }) => ({
			latitude: lat,
			longitude: long
		}))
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
