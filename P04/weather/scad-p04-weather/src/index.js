/**
 * Weather function (Cloudflare Worker)
 *
 * Input:  POST / with a JSON array of route points (time = local time)
 *         [{"lat": 46.95, "lon": 7.44, "ele": 540, "time": "2026-11-09T10:00"}]
 *         "ele" is optional and improves temperature in the mountains.
 * Output: weather at the nearest full hour for every point (via Open-Meteo)
 *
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
const HOUR_MS = 60 * 60 * 1000;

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
		const batchSize = Number(env.BATCH_SIZE ?? 100);

		if (request.method === "GET") {
			return json({
				usage: 'POST a JSON array like [{"lat": 46.95, "lon": 7.44, "ele": 540, "time": "2026-11-09T10:00"}]',
				batch_size: batchSize,
			});
		}
		if (request.method !== "POST") {
			return error(405, "Method not allowed. Use POST.");
		}

		let points;
		try {
			points = JSON.parse(await request.text());
		} catch {
			return error(400, "Invalid JSON.");
		}

		if (points.length === 0) {
			return json({count: 0, results: []});
		}

		const batches = chunk(points, batchSize);

		try {
			const batchResults = await Promise.all(batches.map(fetchBatch));
			const results = batchResults.flatMap((b) => b.results);
			return json({count: results.length, units: batchResults[0].units, results});
		} catch (e) {
			return error(502, `Weather API request failed: ${e.message}`);
		}
	},
};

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

function json(data, status = 200) {
	return new Response(JSON.stringify(data, null, 2), {
		status,
		headers: {"content-type": "application/json"},
	});
}

function error(status, message) {
	return json({error: message}, status);
}
