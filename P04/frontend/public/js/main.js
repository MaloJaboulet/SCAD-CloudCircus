// Entry point: form handling, date limits, workflow polling, restore after reload (F5)
import { $, toInputValue } from "./dom.js";
import { startAnalysis, fetchStatus } from "./api.js";
import { initMap, clearMap, renderMap } from "./map.js";
import { renderOverview, renderTimeline, renderWarnings, renderRaw, clearViews } from "./views.js";

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const FORECAST_DAYS = 15; // Open-Meteo forecast limit
const STORAGE_KEY = "routesafe.instanceId";
const POLL_MS = 2000;
const FINAL_STATES = ["complete", "errored", "terminated"];

// ---------------------------------------------------------------
// Status + result
// ---------------------------------------------------------------
function setStatus(text, isError) {
	const box = $("status");
	box.textContent = text;
	box.className = isError ? "error" : "muted";
}

function clearResults() {
	clearViews();
	clearMap();
}

// Workflow output: { message, result: <risk analyzer output> }
// or only { message } if the workflow stopped early (e.g. R1: file too big)
function renderOutput(output) {
	renderRaw(output);
	const analysis = output && output.result;
	if (!analysis || !Array.isArray(analysis.results)) {
		setStatus((output && output.message) || "The workflow returned no analysis.", true);
		return;
	}
	setStatus((output && output.message) || "Analysis complete.");
	renderOverview(analysis);
	renderMap(analysis.results);
	renderTimeline(analysis.results);
	renderWarnings(analysis.results);
}

function errorText(error) {
	if (!error) return "unknown error";
	return typeof error === "string" ? error : error.message || JSON.stringify(error);
}

// Increased on every new analysis and on "Clear results", so an older polling loop stops
let currentRun = 0;

// Polls the workflow status until it is finished
async function follow(id) {
	const run = ++currentRun;
	while (true) {
		let status;
		try {
			status = await fetchStatus(id);
		} catch (err) {
			if (run === currentRun) setStatus(err.message, true);
			return;
		}
		if (run !== currentRun) return;
		if (status.status === "complete") {
			renderOutput(status.output);
			return;
		}
		if (FINAL_STATES.includes(status.status)) {
			setStatus("Analysis failed: " + errorText(status.error), true);
			return;
		}
		setStatus("Workflow status: " + status.status + " …");
		await new Promise((resolve) => setTimeout(resolve, POLL_MS));
	}
}

// ---------------------------------------------------------------
// Form
// ---------------------------------------------------------------
function showError(message) {
	const box = $("form-error");
	box.textContent = message;
	box.hidden = !message;
}

function checkFile(file) {
	if (!file) return "Please choose a GPX file.";
	if (!file.name.toLowerCase().endsWith(".gpx")) return "The file must be a .gpx file.";
	if (file.size > MAX_FILE_BYTES) return "The file is too large (max 50 MB).";
	return "";
}

// Start time: default now, not in the past, at most FORECAST_DAYS days ahead
function latestStart() {
	const d = new Date();
	d.setDate(d.getDate() + FORECAST_DAYS);
	d.setHours(23, 59, 0, 0);
	return d;
}

function setupStartTime(input) {
	const now = new Date();
	now.setSeconds(0, 0);
	input.min = toInputValue(now);
	input.max = toInputValue(latestStart());
	if (!input.value) input.value = toInputValue(now);
}

function checkStartTime(value) {
	if (!value) return "Please choose a start time.";
	const start = new Date(value);
	const now = new Date();
	now.setSeconds(0, 0);
	if (start < now) return "The start time must not be in the past.";
	if (start > latestStart()) return "The start time must be within the next " + FORECAST_DAYS + " days (weather forecast limit).";
	return "";
}

function validate(form) {
	return checkFile(form.elements.file.files[0])
		|| checkStartTime(form.elements.startTime.value)
		|| (Number(form.elements.paceKmh.value) > 0 ? "" : "Pace must be greater than 0.");
}

document.addEventListener("DOMContentLoaded", () => {
	initMap();

	const form = $("analyze-form");
	const button = $("submit-btn");
	setupStartTime(form.elements.startTime);

	// Check the file size directly after choosing the file
	form.elements.file.addEventListener("change", () => showError(checkFile(form.elements.file.files[0])));
	form.elements.startTime.addEventListener("change", () => showError(checkStartTime(form.elements.startTime.value)));

	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const problem = validate(form);
		showError(problem);
		if (problem) return;

		button.disabled = true;
		button.textContent = "Analyzing...";
		clearResults();
		setStatus("Uploading file …");
		try {
			const id = await startAnalysis(
				form.elements.file.files[0],
				form.elements.startTime.value,
				form.elements.paceKmh.value,
				form.elements.limitAwareness.checked
			);
			try { localStorage.setItem(STORAGE_KEY, id); } catch { /* storage not available */ }
			await follow(id);
		} catch (err) {
			setStatus(err.message, true);
		} finally {
			button.disabled = false;
			button.textContent = "Analyze";
		}
	});

	// Clear results: empty all cards and forget the last analysis (also after F5)
	$("clear-btn").addEventListener("click", () => {
		currentRun++;
		clearResults();
		showError("");
		setStatus("Upload a GPX file and press Analyze.");
		try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage not available */ }
	});

	// After a reload (F5): show the last analysis again
	let lastId = null;
	try { lastId = localStorage.getItem(STORAGE_KEY); } catch { /* storage not available */ }
	if (lastId) {
		setStatus("Loading last analysis …");
		follow(lastId);
	}
});
