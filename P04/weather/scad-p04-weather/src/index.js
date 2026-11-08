/**
 * Weather function (Cloudflare Worker)
 *
 * Input:  POST / with a JSON array of route points (time = local time)
 *         [{"lat": 46.95, "lon": 7.44, "ele": 540, "time": "2026-11-09T10:00"}]
 *         "ele" is optional and improves temperature in the mountains.
 * Output: weather at the nearest full hour for every point (via Open-Meteo)
 *
 * R1 (limit awareness):
 *   - payload larger than MAX_PAYLOAD_MB -> 413
 *   - more Open-Meteo calls needed than MAX_SUBREQUESTS -> 413
 *   Toggle with LIMIT_CHECK in wrangler.jsonc ("on"/"off")
 *   or per request with ?limit=on / ?limit=off
 */

const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
const HOURLY_FIELDS = [
	"temperature_2m",
	"precipitation",
	"precipitation_probability",
	"wind_speed_10m",
	"wind_gusts_10m",
	"weather_code",
];
// Range Open-Meteo accepts for start_date / end_date
const MAX_PAST_DAYS = 90;
const MAX_FUTURE_DAYS = 15;
const TIME_FORMAT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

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
				usage: 'POST a JSON array like [{"lat": 46.95, "lon": 7.44, "ele": 540, "time": "2026-11-09T10:00"}]',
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

		let points;
		try {
			points = JSON.parse(body);
		} catch {
			return error(400, "Invalid JSON.");
		}

		const validationError = validate(points);
		if (validationError) {
			return error(400, validationError);
		}

		const batches = chunk(points, config.batchSize);

		// R1: predict the number of outgoing calls before starting
		if (config.limitCheck && batches.length > config.maxSubrequests) {
			const maxPoints = config.maxSubrequests * config.batchSize;
			return error(
				413,
				`Too many points: ${points.length} would need ${batches.length} API calls, ` +
					`limit is ${config.maxSubrequests} calls (max ${maxPoints} points).`,
			);
		}

		try {
			const batchResults = await Promise.all(batches.map(fetchBatch));
			const results = batchResults.flatMap((b) => b.results);
			return json({ count: results.length, units: batchResults[0].units, results });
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

function validate(points) {
	if (!Array.isArray(points)) {
		return 'Body must be a JSON array like [{"lat": 46.95, "lon": 7.44, "time": "2026-11-09T10:00"}].';
	}
	if (points.length === 0) {
		return "Point list is empty.";
	}

	const today = Date.parse(new Date().toISOString().slice(0, 10) + "T00:00Z");
	const earliest = today - MAX_PAST_DAYS * DAY_MS;
	const latest = today + (MAX_FUTURE_DAYS + 1) * DAY_MS - HOUR_MS;

	for (let i = 0; i < points.length; i++) {
		const p = points[i];
		if (p === null || typeof p !== "object") {
			return `Entry ${i} is not an object.`;
		}
		if (typeof p.lat !== "number" || p.lat < -90 || p.lat > 90) {
			return `Entry ${i}: "lat" must be a number between -90 and 90.`;
		}
		if (typeof p.lon !== "number" || p.lon < -180 || p.lon > 180) {
			return `Entry ${i}: "lon" must be a number between -180 and 180.`;
		}
		if (p.ele !== undefined && typeof p.ele !== "number") {
			return `Entry ${i}: "ele" must be a number (meters) if given.`;
		}
		if (typeof p.time !== "string" || !TIME_FORMAT.test(p.time) || isNaN(toMs(p.time))) {
			return `Entry ${i}: "time" must look like "2026-11-09T10:00" (local time).`;
		}
		const hour = toMs(nearestHour(p.time));
		if (hour < earliest || hour > latest) {
			return `Entry ${i}: "time" must be between ${MAX_PAST_DAYS} days ago and ${MAX_FUTURE_DAYS} days ahead.`;
		}
	}
	return null;
}

// One Open-Meteo call for a whole batch of points
async function fetchBatch(batch) {
	const hours = batch.map((p) => nearestHour(p.time));
	const dates = hours.map((h) => h.slice(0, 10)).sort();

	const params = new URLSearchParams({
		latitude: batch.map((p) => p.lat).join(","),
		longitude: batch.map((p) => p.lon).join(","),
		hourly: HOURLY_FIELDS.join(","),
		start_date: dates[0],
		end_date: dates[dates.length - 1],
		timezone: "auto",
	});
	// "nan" = Open-Meteo uses its own elevation for that point
	if (batch.some((p) => p.ele !== undefined)) {
		params.set("elevation", batch.map((p) => p.ele ?? "nan").join(","));
	}

	const response = await fetch(`${OPEN_METEO_URL}?${params}`);
	if (!response.ok) {
		throw new Error(`Open-Meteo returned ${response.status}: ${await response.text()}`);
	}

	let data = await response.json();
	// Open-Meteo returns an object for one location and an array for several
	if (!Array.isArray(data)) {
		data = [data];
	}

	const u = data[0].hourly_units;
	return {
		units: {
			temperature: u.temperature_2m,
			precipitation: u.precipitation,
			precipitation_probability: u.precipitation_probability,
			wind_speed: u.wind_speed_10m,
		},
		results: data.map((location, i) => formatPoint(batch[i], hours[i], location)),
	};
}

function formatPoint(point, hour, location) {
	const hourly = location.hourly;
	const index = hourly.time.indexOf(hour);
	if (index === -1) {
		throw new Error(`No data for ${hour} at ${point.lat},${point.lon}.`);
	}

	return {
		lat: point.lat,
		lon: point.lon,
		ele: point.ele ?? location.elevation,
		time: point.time,
		weather: {
			hour,
			temperature: hourly.temperature_2m[index],
			precipitation: hourly.precipitation[index],
			precipitation_probability: hourly.precipitation_probability[index],
			wind_speed: hourly.wind_speed_10m[index],
			wind_gusts: hourly.wind_gusts_10m[index],
			weather_code: hourly.weather_code[index],
			description: describe(hourly.weather_code[index]),
		},
	};
}

// Local time strings are handled as if they were UTC, so no timezone shift happens.
function toMs(time) {
	return Date.parse(time + "Z");
}

// "2026-11-09T10:24" -> "2026-11-09T10:00", "2026-11-09T23:40" -> "2026-11-10T00:00"
function nearestHour(time) {
	const ms = Math.round(toMs(time) / HOUR_MS) * HOUR_MS;
	return new Date(ms).toISOString().slice(0, 16);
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
