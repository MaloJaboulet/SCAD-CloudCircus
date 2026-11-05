/**
 * Weather function (Cloudflare Worker)
 *
 * Input:  POST / with a JSON array of coordinates
 *         [{"lat": 47.37, "lon": 8.54}, {"lat": 46.95, "lon": 7.44}]
 * Output: current weather + 3-day forecast per coordinate (via Open-Meteo)
 *
 * R1 (limit awareness):
 *   - payload larger than MAX_PAYLOAD_MB -> 413
 *   - more Open-Meteo calls needed than MAX_SUBREQUESTS -> 413
 *   Toggle with LIMIT_CHECK in wrangler.jsonc ("on"/"off")
 *   or per request with ?limit=on / ?limit=off
 */

const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
const FORECAST_DAYS = 3;

// WMO weather codes used by Open-Meteo
const WEATHER_CODES = {
	0: "Clear sky",
	1: "Mainly clear",
	2: "Partly cloudy",
	3: "Overcast",
	45: "Fog",
	48: "Depositing rime fog",
	51: "Light drizzle",
	53: "Moderate drizzle",
	55: "Dense drizzle",
	56: "Light freezing drizzle",
	57: "Dense freezing drizzle",
	61: "Light rain",
	63: "Moderate rain",
	65: "Heavy rain",
	66: "Light freezing rain",
	67: "Heavy freezing rain",
	71: "Light snowfall",
	73: "Moderate snowfall",
	75: "Heavy snowfall",
	77: "Snow grains",
	80: "Light rain showers",
	81: "Moderate rain showers",
	82: "Violent rain showers",
	85: "Light snow showers",
	86: "Heavy snow showers",
	95: "Thunderstorm",
	96: "Thunderstorm with light hail",
	99: "Thunderstorm with heavy hail",
};

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		const config = readConfig(env, url);

		if (request.method === "GET") {
			return json({
				usage: 'POST a JSON array like [{"lat": 47.37, "lon": 8.54}]',
				limit_check: config.limitCheck,
				max_payload_mb: config.maxPayloadMb,
				batch_size: config.batchSize,
				max_subrequests: config.maxSubrequests,
			});
		}
		if (request.method !== "POST") {
			return error(405, "Method not allowed. Use POST.");
		}

		const maxBytes = config.maxPayloadMb * 1024 * 1024;

		// R1: reject early based on the Content-Length header
		const declaredSize = Number(request.headers.get("content-length"));
		if (config.limitCheck && declaredSize > maxBytes) {
			return payloadTooLarge(declaredSize, maxBytes);
		}

		const body = await request.text();

		// R1: check the real size too (header can be missing or wrong)
		const actualSize = new TextEncoder().encode(body).length;
		if (config.limitCheck && actualSize > maxBytes) {
			return payloadTooLarge(actualSize, maxBytes);
		}

		let coordinates;
		try {
			coordinates = JSON.parse(body);
		} catch {
			return error(400, "Invalid JSON.");
		}

		const validationError = validate(coordinates);
		if (validationError) {
			return error(400, validationError);
		}

		const batches = chunk(coordinates, config.batchSize);

		// R1: predict the number of outgoing calls before starting
		if (config.limitCheck && batches.length > config.maxSubrequests) {
			const maxCoordinates = config.maxSubrequests * config.batchSize;
			return error(
				413,
				`Too many coordinates: ${coordinates.length} would need ${batches.length} API calls, ` +
					`limit is ${config.maxSubrequests} calls (max ${maxCoordinates} coordinates).`,
			);
		}

		try {
			const results = (await Promise.all(batches.map(fetchBatch))).flat();
			return json({ count: results.length, results });
		} catch (e) {
			return error(502, `Weather API request failed: ${e.message}`);
		}
	},
};

function readConfig(env, url) {
	const queryLimit = url.searchParams.get("limit");
	const limitSetting = queryLimit ?? env.LIMIT_CHECK ?? "on";
	return {
		limitCheck: limitSetting !== "off",
		maxPayloadMb: Number(env.MAX_PAYLOAD_MB ?? 1),
		batchSize: Number(env.BATCH_SIZE ?? 100),
		maxSubrequests: Number(env.MAX_SUBREQUESTS ?? 50),
	};
}

function validate(coordinates) {
	if (!Array.isArray(coordinates)) {
		return 'Body must be a JSON array like [{"lat": 47.37, "lon": 8.54}].';
	}
	if (coordinates.length === 0) {
		return "Coordinate list is empty.";
	}
	for (let i = 0; i < coordinates.length; i++) {
		const c = coordinates[i];
		if (c === null || typeof c !== "object") {
			return `Entry ${i} is not an object.`;
		}
		if (typeof c.lat !== "number" || c.lat < -90 || c.lat > 90) {
			return `Entry ${i}: "lat" must be a number between -90 and 90.`;
		}
		if (typeof c.lon !== "number" || c.lon < -180 || c.lon > 180) {
			return `Entry ${i}: "lon" must be a number between -180 and 180.`;
		}
	}
	return null;
}

// One Open-Meteo call for a whole batch of coordinates
async function fetchBatch(batch) {
	const params = new URLSearchParams({
		latitude: batch.map((c) => c.lat).join(","),
		longitude: batch.map((c) => c.lon).join(","),
		current: "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code",
		daily: "weather_code,temperature_2m_max,temperature_2m_min",
		forecast_days: String(FORECAST_DAYS),
		timezone: "auto",
	});

	const response = await fetch(`${OPEN_METEO_URL}?${params}`);
	if (!response.ok) {
		throw new Error(`Open-Meteo returned ${response.status}: ${await response.text()}`);
	}

	let data = await response.json();
	// Open-Meteo returns an object for one location and an array for several
	if (!Array.isArray(data)) {
		data = [data];
	}

	return data.map((location, i) => formatLocation(batch[i], location));
}

function formatLocation(coordinate, location) {
	const current = location.current;
	const daily = location.daily;

	return {
		lat: coordinate.lat,
		lon: coordinate.lon,
		timezone: location.timezone,
		current: {
			time: current.z.iso.time,
			temperature: current.temperature_2m,
			humidity: current.relative_humidity_2m,
			wind_speed: current.wind_speed_10m,
			weather: describe(current.weather_code),
		},
		forecast: daily.time.map((date, d) => ({
			date,
			temp_min: daily.temperature_2m_min[d],
			temp_max: daily.temperature_2m_max[d],
			weather: describe(daily.weather_code[d]),
		})),
		units: {
			temperature: location.current_units.temperature_2m,
			humidity: location.current_units.relative_humidity_2m,
			wind_speed: location.current_units.wind_speed_10m,
		},
	};
}

function describe(code) {
	return WEATHER_CODES[code] ?? `Unknown (${code})`;
}

function chunk(list, size) {
	const chunks = [];
	for (let i = 0; i < list.length; i += size) {
		chunks.push(list.slice(i, i + size));
	}
	return chunks;
}

function payloadTooLarge(size, maxBytes) {
	const sizeMb = (size / 1024 / 1024).toFixed(2);
	const maxMb = (maxBytes / 1024 / 1024).toFixed(2);
	return error(413, `Payload too large: ${sizeMb} MB, limit is ${maxMb} MB.`);
}

function json(data, status = 200) {
	return new Response(JSON.stringify(data, null, 2), {
		status,
		headers: { "content-type": "application/json" },
	});
}

function error(status, message) {
	return json({ error: message }, status);
}
