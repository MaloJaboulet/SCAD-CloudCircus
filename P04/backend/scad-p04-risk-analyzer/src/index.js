const WEATHER_CODES = {
	severe: new Set([95, 96, 99]),
	high: new Set([65, 67, 75, 77, 82]),
	moderate: new Set([56, 57, 66, 71, 73, 81]),
};

const jsonResponse = (body, status = 200, headers = {}) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json; charset=utf-8", ...headers },
	});

const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);

const addFactor = (factors, score, reason) => {
	if (score > 1) factors.push({ score, reason });
};

export function scoreWeather(weather) {
	const factors = [];
	const {
		temperature,
		precipitation,
		precipitation_probability: precipitationProbability,
		wind_speed: windSpeed,
		wind_gusts: windGusts,
		weather_code: weatherCode,
	} = weather;

	if (temperature <= -15 || temperature >= 35) addFactor(factors, 5, "Extreme temperature");
	else if (temperature <= -5 || temperature >= 30) addFactor(factors, 4, "Dangerous temperature");
	else if (temperature <= 0 || temperature >= 25) addFactor(factors, 3, "Uncomfortable temperature");
	else if (temperature <= 5 || temperature >= 20) addFactor(factors, 2, "Challenging temperature");

	if (precipitation >= 10) addFactor(factors, 5, "Very heavy precipitation");
	else if (precipitation >= 5) addFactor(factors, 4, "Heavy precipitation");
	else if (precipitation >= 2) addFactor(factors, 3, "Moderate precipitation");
	else if (precipitation > 0) addFactor(factors, 2, "Precipitation");

	if (precipitationProbability >= 80) addFactor(factors, 4, "Very high precipitation probability");
	else if (precipitationProbability >= 60) addFactor(factors, 3, "High precipitation probability");
	else if (precipitationProbability >= 30) addFactor(factors, 2, "Possible precipitation");

	if (windSpeed >= 60) addFactor(factors, 5, "Extreme wind");
	else if (windSpeed >= 45) addFactor(factors, 4, "Dangerous wind");
	else if (windSpeed >= 30) addFactor(factors, 3, "Strong wind");
	else if (windSpeed >= 20) addFactor(factors, 2, "Windy conditions");

	if (windGusts >= 90) addFactor(factors, 5, "Extreme wind gusts");
	else if (windGusts >= 70) addFactor(factors, 4, "Dangerous wind gusts");
	else if (windGusts >= 50) addFactor(factors, 3, "Strong wind gusts");
	else if (windGusts >= 35) addFactor(factors, 2, "Wind gusts");

	if (WEATHER_CODES.severe.has(weatherCode)) addFactor(factors, 5, "Thunderstorm or lightning");
	else if (WEATHER_CODES.high.has(weatherCode)) addFactor(factors, 4, "Heavy rain or snow");
	else if (WEATHER_CODES.moderate.has(weatherCode)) addFactor(factors, 3, "Freezing or moderate snow/rain");

	const highestFactor = factors.reduce((highest, factor) => Math.max(highest, factor.score), 1);
	const elevatedScore = factors.length >= 3 ? highestFactor + 1 : highestFactor;
	const reasons = [...factors].sort((first, second) => second.score - first.score).map((factor) => factor.reason);
	if (factors.length >= 3) reasons.push("Several hazardous conditions together");

	return {
		risk: Math.min(5, elevatedScore),
		reasons,
	};
}

function validatePoint(point, index) {
	if (!point || typeof point !== "object" || Array.isArray(point)) {
		return `results[${index}] must be an object`;
	}
	if (!isFiniteNumber(point.lat) || !isFiniteNumber(point.lon) || typeof point.time !== "string") {
		return `results[${index}] must contain numeric lat/lon and a time string`;
	}
	const weather = point.weather;
	const fields = [
		"temperature",
		"precipitation",
		"precipitation_probability",
		"wind_speed",
		"wind_gusts",
		"weather_code",
	];
	if (!weather || typeof weather !== "object" || fields.some((field) => !isFiniteNumber(weather[field]))) {
		return `results[${index}].weather must contain numeric weather fields`;
	}
	if (weather.precipitation < 0 || weather.precipitation_probability < 0 || weather.precipitation_probability > 100 || weather.wind_speed < 0 || weather.wind_gusts < 0) {
		return `results[${index}].weather contains an invalid range`;
	}
	return null;
}

function summarizeResults(results, risk) {
	const riskLabels = ["No", "Low", "Moderate", "High", "Very high"];
	const elevatedPoints = results.filter((point) => point.risk > 1).length;
	const mainConcerns = [...new Set(results.flatMap((point) => point.reasons))].slice(0, 3);
	const riskLabel = riskLabels[risk - 1];

	if (results.length === 0) {
		return {
			risk_label: "No risk",
			text: "No route points were provided, so no weather-related hiking risk was identified.",
			elevated_points: 0,
			main_concerns: [],
		};
	}

	const concernText = mainConcerns.length > 0
		? ` Main concerns: ${mainConcerns.join(", ")}.`
		: " No significant weather hazards were identified.";

	return {
		risk_label: `${riskLabel} hiking risk`,
		text: `${riskLabel} hiking risk across ${results.length} route point${results.length === 1 ? "" : "s"}. ${elevatedPoints} point${elevatedPoints === 1 ? " has" : "s have"} elevated risk.${concernText}`,
		elevated_points: elevatedPoints,
		main_concerns: mainConcerns,
	};
}

export default {
	async fetch(request) {
		if (request.method !== "POST") {
			return jsonResponse({ error: "Only POST requests are supported" }, 405, { allow: "POST" });
		}

		let input;
		try {
			input = await request.json();
		} catch {
			return jsonResponse({ error: "Request body must be valid JSON" }, 400);
		}

		if (!input || typeof input !== "object" || Array.isArray(input) || !Array.isArray(input.results) || !Number.isInteger(input.count) || input.count !== input.results.length) {
			return jsonResponse({ error: "Body must contain count matching a results array" }, 400);
		}

		for (let index = 0; index < input.results.length; index += 1) {
			const error = validatePoint(input.results[index], index);
			if (error) return jsonResponse({ error }, 400);
		}

		const results = input.results.map((point) => ({
			...point,
			...scoreWeather(point.weather),
		}));
		const risk = results.reduce((highest, point) => Math.max(highest, point.risk), 1);

		return jsonResponse({
			count: results.length,
			risk,
			summary: summarizeResults(results, risk),
			units: input.units ?? {},
			results,
		});
	},
};
