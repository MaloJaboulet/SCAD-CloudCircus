import {
	env,
	createExecutionContext,
	waitOnExecutionContext,
	SELF,
} from "cloudflare:test";
import { describe, it, expect } from "vitest";
import worker from "../src";

const units = {
	temperature: "°C",
	precipitation: "mm",
	precipitation_probability: "%",
	wind_speed: "km/h",
};

const point = (weather = {}) => ({
	lat: 46.95,
	lon: 7.44,
	time: "2026-11-09T10:00",
	weather: {
		temperature: 10,
		precipitation: 0,
		precipitation_probability: 0,
		wind_speed: 5,
		wind_gusts: 10,
		weather_code: 0,
		...weather,
	},
});

const requestFor = (results) => new Request("http://example.com", {
	method: "POST",
	headers: { "content-type": "application/json" },
	body: JSON.stringify({ count: results.length, units, results }),
});

describe("hiking weather risk worker", () => {
	it("returns a safe score and per-point result", async () => {
		const ctx = createExecutionContext();
		const response = await worker.fetch(requestFor([point()]), env, ctx);
		await waitOnExecutionContext(ctx);
		const body = await response.json();

		expect(response.status).toBe(200);
		expect(body.risk).toBe(1);
		expect(body.summary).toMatchObject({
			risk_label: "No hiking risk",
			elevated_points: 0,
			main_concerns: [],
		});
		expect(body.results[0].risk).toBe(1);
		expect(body.results[0].reasons).toEqual([]);
	});

	it("raises risk for severe weather and combines hazards", async () => {
		const response = await SELF.fetch("http://example.com", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				count: 1,
				units,
				results: [point({
					temperature: 25,
					precipitation: 2,
					precipitation_probability: 60,
					weather_code: 95,
				})],
			}),
		});
		const body = await response.json();

		expect(body.risk).toBe(5);
		expect(body.summary.risk_label).toBe("Very high hiking risk");
		expect(body.summary.elevated_points).toBe(1);
		expect(body.summary.text).toContain("Thunderstorm or lightning");
		expect(body.results[0].reasons).toContain("Thunderstorm or lightning");
		expect(body.results[0].reasons).toContain("Several hazardous conditions together");
	});

	it("uses the highest point risk for the route", async () => {
		const response = await worker.fetch(requestFor([point(), point({ wind_speed: 60 })]), env, createExecutionContext());
		const body = await response.json();

		expect(body.risk).toBe(5);
		expect(body.results.map((result) => result.risk)).toEqual([1, 5]);
	});

	it("returns risk 1 for an empty route", async () => {
		const response = await worker.fetch(requestFor([]), env, createExecutionContext());
		expect(await response.json()).toMatchObject({
			count: 0,
			risk: 1,
			results: [],
			summary: { risk_label: "No risk", elevated_points: 0 },
		});
	});

	it("rejects malformed JSON and invalid weather data", async () => {
		const malformed = await worker.fetch(new Request("http://example.com", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: "not-json",
		}), env, createExecutionContext());
		const invalid = await worker.fetch(requestFor([point({ wind_gusts: -1 })]), env, createExecutionContext());

		expect(malformed.status).toBe(400);
		expect(invalid.status).toBe(400);
		expect((await malformed.json()).error).toBeTruthy();
		expect((await invalid.json()).error).toBeTruthy();
	});

	it("rejects unsupported methods", async () => {
		const response = await SELF.fetch("http://example.com");

		expect(response.status).toBe(405);
		expect(response.headers.get("allow")).toBe("POST");
	});
});
