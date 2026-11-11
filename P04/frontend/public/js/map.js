// Map: swisstopo GeoAdmin API (ga + ol are loaded globally by loader.js in index.html)
import { $, RISK_COLORS } from "./dom.js";

let map = null;
let source = null;

export function initMap() {
	if (map) return;
	if (typeof ga === "undefined" || typeof ol === "undefined") {
		$("map").textContent = "The swisstopo map could not be loaded.";
		return;
	}
	source = new ol.source.Vector();
	map = new ga.Map({
		target: "map",
		layers: [ga.layer.create("ch.swisstopo.pixelkarte-farbe"), new ol.layer.Vector({ source })],
		view: new ol.View({ resolution: 500, center: [2670000, 1160000] }),
	});
}

export function clearMap() {
	if (source) source.clear();
}

function circle(color, radius) {
	return new ol.style.Style({
		image: new ol.style.Circle({
			radius,
			fill: new ol.style.Fill({ color }),
			stroke: new ol.style.Stroke({ color: "#ffffff", width: 2 }),
		}),
	});
}

// points: analyzer results [{ lat, lon, risk }]
export function renderMap(points) {
	initMap();
	if (!map) return;
	source.clear();
	if (!points.length) return;

	const projection = map.getView().getProjection();
	const coords = points.map((p) => ol.proj.transform([p.lon, p.lat], "EPSG:4326", projection));

	const line = new ol.Feature(new ol.geom.LineString(coords));
	line.setStyle(new ol.style.Style({ stroke: new ol.style.Stroke({ color: "#1f1f1d", width: 3 }) }));
	source.addFeature(line);

	// One dot per checked point, coloured by risk; risky points drawn last (on top) and bigger
	points
		.map((p, i) => ({ p, coord: coords[i] }))
		.sort((a, b) => a.p.risk - b.p.risk)
		.forEach(({ p, coord }) => {
			const dot = new ol.Feature(new ol.geom.Point(coord));
			dot.setStyle(circle(RISK_COLORS[p.risk - 1], p.risk >= 4 ? 8 : 6));
			source.addFeature(dot);
		});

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
