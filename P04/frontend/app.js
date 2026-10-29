(() => {
	"use strict";

	const MAX_FILE_BYTES = 50 * 1024 * 1024;

	// ---------------------------------------------------------------
	// Demo data. Replace analyzeTrack() below with a real API call later.
	// ---------------------------------------------------------------
	const DEMO_RESULT = {
		distanceKm: 18.4,
		ascentM: 1120,
		samplePoints: 10,
		route: "small",
		track: [
			{ km: 0, lat: 46.5425, lng: 7.9610, ele: 1850 },
			{ km: 3, lat: 46.5480, lng: 7.9730, ele: 2010 },
			{ km: 6, lat: 46.5560, lng: 7.9850, ele: 2240 },
			{ km: 9, lat: 46.5610, lng: 8.0010, ele: 2120 },
			{ km: 12, lat: 46.5690, lng: 8.0140, ele: 2480 },
			{ km: 14, lat: 46.5740, lng: 8.0260, ele: 2710 },
			{ km: 16, lat: 46.5770, lng: 8.0390, ele: 2550 },
			{ km: 18.4, lat: 46.5810, lng: 8.0520, ele: 2300 },
		],
		warnings: [
			{ km: 14, time: "15:30", type: "Thunderstorm risk", severity: "high" },
			{ km: 10, time: "13:10", type: "Strong gusts", severity: "medium" },
		],
	};

	/**
	 * Analyze a GPX track.
	 * For now this returns demo data and makes no network call.
	 * Later: send `formData` with fetch("/analyze", { method: "POST", body: formData })
	 * and return the parsed JSON.
	 */
	async function analyzeTrack(formData) {
		await new Promise((resolve) => setTimeout(resolve, 400));
		return DEMO_RESULT;
	}

	// ---------------------------------------------------------------
	// Helpers
	// ---------------------------------------------------------------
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

	function nearestPoint(track, km) {
		return track.reduce((best, p) =>
			Math.abs(p.km - km) < Math.abs(best.km - km) ? p : best, track[0]);
	}

	// ---------------------------------------------------------------
	// Rendering
	// ---------------------------------------------------------------
	// Map: swisstopo GeoAdmin API (loaded in index.html via loader.js).
	let map = null;
	let vectorSource = null;

	function olStyle(color, radius) {
		return new ol.style.Style({
			image: new ol.style.Circle({
				radius: radius,
				fill: new ol.style.Fill({ color: color }),
				stroke: new ol.style.Stroke({ color: "#ffffff", width: 2 }),
			}),
		});
	}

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

	// lat/lng (WGS84) -> the map's own projection (Swiss coordinates)
	function toMapCoord(p) {
		return ol.proj.transform([p.lng, p.lat], "EPSG:4326", map.getView().getProjection());
	}

	function renderStats(data) {
		const box = $("stats");
		box.replaceChildren(
			statItem("Distance", data.distanceKm + " km"),
			statItem("Ascent", data.ascentM + " m"),
			statItem("Sample points", String(data.samplePoints)),
			el("span", "badge", "route: " + data.route)
		);
	}

	function renderMap(data) {
		initMap();
		if (!map) return;
		vectorSource.clear();

		const coords = data.track.map(toMapCoord);

		const line = new ol.Feature(new ol.geom.LineString(coords));
		line.setStyle(new ol.style.Style({
			stroke: new ol.style.Stroke({ color: "#1d5fa8", width: 4 }),
		}));
		vectorSource.addFeature(line);

		const start = new ol.Feature(new ol.geom.Point(coords[0]));
		start.setStyle(olStyle("#1f1f1d", 7));
		const end = new ol.Feature(new ol.geom.Point(coords[coords.length - 1]));
		end.setStyle(olStyle("#1f1f1d", 7));
		vectorSource.addFeatures([start, end]);

		data.warnings.forEach((w) => {
			const marker = new ol.Feature(new ol.geom.Point(toMapCoord(nearestPoint(data.track, w.km))));
			marker.setStyle(olStyle("#8a2b0b", 9));
			vectorSource.addFeature(marker);
		});

		// Zoom to the route (works the same across OpenLayers versions)
		const xs = coords.map((c) => c[0]);
		const ys = coords.map((c) => c[1]);
		const minX = Math.min(...xs), maxX = Math.max(...xs);
		const minY = Math.min(...ys), maxY = Math.max(...ys);
		const size = map.getSize() || [600, 300];
		const resolution = Math.max(
			(maxX - minX) / size[0],
			(maxY - minY) / size[1],
			1
		) * 1.3;
		const view = map.getView();
		view.setCenter([(minX + maxX) / 2, (minY + maxY) / 2]);
		view.setResolution(resolution);
	}

	function renderProfile(data) {
		const W = 600, H = 140, PAD = 8;
		const track = data.track;
		const maxKm = track[track.length - 1].km || 1;
		const eles = track.map((p) => p.ele);
		const minE = Math.min(...eles);
		const maxE = Math.max(...eles);
		const rangeE = maxE - minE || 1;

		const x = (km) => PAD + (km / maxKm) * (W - 2 * PAD);
		const y = (ele) => H - PAD - ((ele - minE) / rangeE) * (H - 2 * PAD);

		const ns = "http://www.w3.org/2000/svg";
		const svg = document.createElementNS(ns, "svg");
		svg.setAttribute("viewBox", "0 0 " + W + " " + H);
		svg.setAttribute("role", "img");
		svg.setAttribute("aria-label", "Elevation profile from " + minE + " to " + maxE + " metres");

		const pts = track.map((p) => x(p.km).toFixed(1) + "," + y(p.ele).toFixed(1));
		const area = document.createElementNS(ns, "polygon");
		area.setAttribute("points", [x(0) + "," + (H - PAD)].concat(pts, [x(maxKm) + "," + (H - PAD)]).join(" "));
		area.setAttribute("fill", "#c9d8ea");
		area.setAttribute("stroke", "#1d5fa8");
		area.setAttribute("stroke-width", "2");
		svg.appendChild(area);

		data.warnings.forEach((w) => {
			const line = document.createElementNS(ns, "line");
			line.setAttribute("x1", x(w.km));
			line.setAttribute("x2", x(w.km));
			line.setAttribute("y1", PAD);
			line.setAttribute("y2", H - PAD);
			line.setAttribute("stroke", "#8a2b0b");
			line.setAttribute("stroke-width", "2");
			line.setAttribute("stroke-dasharray", "5 4");
			svg.appendChild(line);
		});

		const axis = el("div", "axis");
		axis.append(el("span", "", "0 km"), el("span", "", minE + "–" + maxE + " m"), el("span", "", maxKm + " km"));
		$("profile").replaceChildren(svg, axis);
	}

	function renderWarnings(data) {
		const list = $("warnings");
		if (!data.warnings.length) {
			list.replaceChildren(el("li", "muted", "No warnings for this route."));
			return;
		}
		list.replaceChildren(
			...data.warnings.map((w) => {
				const li = document.createElement("li");
				li.append(
					el("span", "severity " + w.severity, w.severity.toUpperCase()),
					el("strong", "", w.type),
					el("span", "muted", "km " + w.km + " · around " + w.time)
				);
				return li;
			})
		);
	}

	function renderAll(data) {
		renderStats(data);
		renderMap(data);
		renderProfile(data);
		renderWarnings(data);
	}

	// ---------------------------------------------------------------
	// Form handling
	// ---------------------------------------------------------------
	function showError(message) {
		const box = $("form-error");
		box.textContent = message;
		box.hidden = !message;
	}

	function validate(form) {
		const file = form.elements.file.files[0];
		if (!file) return "Please choose a GPX file.";
		if (!file.name.toLowerCase().endsWith(".gpx")) return "The file must be a .gpx file.";
		if (file.size > MAX_FILE_BYTES) return "The file is too large (max 50 MB).";
		const sampleKm = Number(form.elements.sampleKm.value);
		if (!(sampleKm > 0)) return "sampleKm must be greater than 0.";
		return "";
	}

	document.addEventListener("DOMContentLoaded", () => {
		initMap();

		const form = $("analyze-form");
		const button = $("submit-btn");

		form.addEventListener("submit", async (event) => {
			event.preventDefault();
			const problem = validate(form);
			showError(problem);
			if (problem) return;

			button.disabled = true;
			button.textContent = "Analyzing...";
			try {
				const data = await analyzeTrack(new FormData(form));
				renderAll(data);
			} catch (err) {
				showError("Analysis failed. Please try again.");
			} finally {
				button.disabled = false;
				button.textContent = "Analyze";
			}
		});
	});
})();
