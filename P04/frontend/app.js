(() => {
	"use strict";

	const MAX_FILE_BYTES = 50 * 1024 * 1024;
	const STORAGE_KEY = "routesafe.instanceId";
	const POLL_MS = 2000;
	const FINAL_STATES = ["complete", "errored", "terminated"];

	const $ = (id) => document.getElementById(id);

	function el(tag, className, text) {
		const node = document.createElement(tag);
		if (className) node.className = className;
		if (text !== undefined) node.textContent = text;
		return node;
	}

	function statItem(label, value) {
		const span = el("span");
		span.append(el("span", "label", label + " "), el("strong", "", value));
		return span;
	}

	// ---------------------------------------------------------------
	// API (our own server, see server.js)
	// ---------------------------------------------------------------
	async function startAnalysis(file, startTime, paceKmh, limitAwareness) {
		const query = new URLSearchParams({ startTime, paceKmh, limitAwareness });
		const res = await fetch("/api/analyze?" + query, { method: "POST", body: file });
		const body = await res.json();
		if (!res.ok) throw new Error(body.error || "Upload failed.");
		return body.id;
	}

	async function fetchStatus(id) {
		const res = await fetch("/api/status?id=" + encodeURIComponent(id));
		const body = await res.json();
		if (!res.ok) throw new Error(body.error || "Status request failed.");
		return body;
	}

	// ---------------------------------------------------------------
	// Map: swisstopo GeoAdmin API (loaded in index.html via loader.js)
	// ---------------------------------------------------------------
	let map = null;
	let vectorSource = null;

	function initMap() {
		if (map) return;
		if (typeof ga === "undefined" || typeof ol === "undefined") {
			$("map").textContent = "The swisstopo map could not be loaded.";
			return;
		}
		vectorSource = new ol.source.Vector();
		map = new ga.Map({
			target: "map",
			layers: [
				ga.layer.create("ch.swisstopo.pixelkarte-farbe"),
				new ol.layer.Vector({ source: vectorSource }),
			],
			view: new ol.View({ resolution: 500, center: [2670000, 1160000] }),
		});
	}

	function pointStyle(color) {
		return new ol.style.Style({
			image: new ol.style.Circle({
				radius: 7,
				fill: new ol.style.Fill({ color: color }),
				stroke: new ol.style.Stroke({ color: "#ffffff", width: 2 }),
			}),
		});
	}

	function renderMap(points) {
		initMap();
		if (!map) return;
		vectorSource.clear();
		if (!points.length) return;

		const projection = map.getView().getProjection();
		const coords = points.map((p) => ol.proj.transform([p.long, p.lat], "EPSG:4326", projection));

		const line = new ol.Feature(new ol.geom.LineString(coords));
		line.setStyle(new ol.style.Style({ stroke: new ol.style.Stroke({ color: "#1d5fa8", width: 4 }) }));
		const start = new ol.Feature(new ol.geom.Point(coords[0]));
		const end = new ol.Feature(new ol.geom.Point(coords[coords.length - 1]));
		start.setStyle(pointStyle("#1f1f1d"));
		end.setStyle(pointStyle("#1f1f1d"));
		vectorSource.addFeatures([line, start, end]);

		// Zoom to the route
		const xs = coords.map((c) => c[0]);
		const ys = coords.map((c) => c[1]);
		const minX = Math.min(...xs), maxX = Math.max(...xs);
		const minY = Math.min(...ys), maxY = Math.max(...ys);
		const size = map.getSize() || [600, 300];
		const view = map.getView();
		view.setCenter([(minX + maxX) / 2, (minY + maxY) / 2]);
		view.setResolution(Math.max((maxX - minX) / size[0], (maxY - minY) / size[1], 1) * 1.3);
	}

	// ---------------------------------------------------------------
	// Stats + elevation profile (from the parser coordinates)
	// ---------------------------------------------------------------
	function distanceKm(a, b) {
		const R = 6371;
		const rad = (d) => (d * Math.PI) / 180;
		const dLat = rad(b.lat - a.lat);
		const dLng = rad(b.long - a.long);
		const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
		return 2 * R * Math.asin(Math.sqrt(h));
	}

	// Adds the cumulative distance (km) to every point
	function withKm(points) {
		let km = 0;
		return points.map((p, i) => {
			if (i > 0) km += distanceKm(points[i - 1], p);
			return { ...p, km };
		});
	}

	function renderStats(track) {
		let ascent = 0;
		for (let i = 1; i < track.length; i++) {
			const diff = (track[i].elevation ?? 0) - (track[i - 1].elevation ?? 0);
			if (diff > 0) ascent += diff;
		}
		$("stats").replaceChildren(
			statItem("Distance", track[track.length - 1].km.toFixed(1) + " km"),
			statItem("Ascent", Math.round(ascent) + " m"),
			statItem("Points", String(track.length))
		);
	}

	function renderProfile(track) {
		const withEle = track.filter((p) => p.elevation !== null && p.elevation !== undefined);
		if (withEle.length < 2) {
			$("profile").replaceChildren(el("p", "muted", "No elevation data in this file."));
			return;
		}
		const W = 600, H = 140, PAD = 8;
		const maxKm = track[track.length - 1].km || 1;
		const eles = withEle.map((p) => p.elevation);
		const minE = Math.round(Math.min(...eles));
		const maxE = Math.round(Math.max(...eles));
		const rangeE = maxE - minE || 1;
		const x = (km) => PAD + (km / maxKm) * (W - 2 * PAD);
		const y = (ele) => H - PAD - ((ele - minE) / rangeE) * (H - 2 * PAD);

		const ns = "http://www.w3.org/2000/svg";
		const svg = document.createElementNS(ns, "svg");
		svg.setAttribute("viewBox", "0 0 " + W + " " + H);
		svg.setAttribute("role", "img");
		svg.setAttribute("aria-label", "Elevation profile from " + minE + " to " + maxE + " metres");

		const pts = withEle.map((p) => x(p.km).toFixed(1) + "," + y(p.elevation).toFixed(1));
		const area = document.createElementNS(ns, "polygon");
		area.setAttribute("points", [x(0) + "," + (H - PAD)].concat(pts, [x(maxKm) + "," + (H - PAD)]).join(" "));
		area.setAttribute("fill", "#c9d8ea");
		area.setAttribute("stroke", "#1d5fa8");
		area.setAttribute("stroke-width", "2");
		svg.appendChild(area);

		const axis = el("div", "axis");
		axis.append(el("span", "", "0 km"), el("span", "", minE + "–" + maxE + " m"), el("span", "", maxKm.toFixed(1) + " km"));
		$("profile").replaceChildren(svg, axis);
	}

	// ---------------------------------------------------------------
	// Workflow result
	// ---------------------------------------------------------------
	function setStatus(text, isError) {
		const box = $("status");
		box.textContent = text;
		box.className = isError ? "error" : "muted";
	}

	function clearResults() {
		$("stats").replaceChildren();
		$("profile").replaceChildren(el("p", "muted", "No data yet."));
		$("risk").textContent = "No data yet.";
		$("risk").className = "json muted";
		if (vectorSource) vectorSource.clear();
	}

	// Expected workflow output: { parsed: { coordinates: [{ lat, long, elevation }] }, risk: {...} }
	function renderResult(output) {
		const points = (output && output.parsed && output.parsed.coordinates) || [];
		if (points.length) {
			const track = withKm(points);
			renderStats(track);
			renderMap(points);
			renderProfile(track);
		} else {
			$("profile").replaceChildren(el("p", "muted", "No route data in the workflow output."));
		}

		const risk = output && output.risk;
		$("risk").textContent = risk === undefined ? "No risk analyzer output." : JSON.stringify(risk, null, 2);
		$("risk").className = risk === undefined ? "json muted" : "json";
	}

	function errorText(error) {
		if (!error) return "unknown error";
		return typeof error === "string" ? error : error.message || JSON.stringify(error);
	}

	// Polls the workflow status until it is finished
	async function follow(id) {
		while (true) {
			let status;
			try {
				status = await fetchStatus(id);
			} catch (err) {
				setStatus(err.message, true);
				return;
			}
			if (status.status === "complete") {
				setStatus("Analysis complete.");
				renderResult(status.output);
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
	// Form handling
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

	function validate(form) {
		const fileProblem = checkFile(form.elements.file.files[0]);
		if (fileProblem) return fileProblem;
		if (!form.elements.startTime.value) return "Please choose a start time.";
		if (!(Number(form.elements.paceKmh.value) > 0)) return "Pace must be greater than 0.";
		return "";
	}

	document.addEventListener("DOMContentLoaded", () => {
		initMap();

		const form = $("analyze-form");
		const button = $("submit-btn");

		// Check the file size directly after choosing the file
		form.elements.file.addEventListener("change", () => {
			showError(checkFile(form.elements.file.files[0]));
		});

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

		// After a reload (F5): show the last analysis again
		let lastId = null;
		try { lastId = localStorage.getItem(STORAGE_KEY); } catch { /* storage not available */ }
		if (lastId) {
			setStatus("Loading last analysis …");
			follow(lastId);
		}
	});
})();
