// Renders the risk analyzer output (see risk-analyzer_usage.md):
// { count, risk, summary: { risk_label, text, elevated_points, main_concerns }, results: [{ lat, lon, ele?, time, weather, risk, reasons }] }
import { $, el, svgEl, riskBadge, formatTime, formatDuration, toDate, RISK_COLORS } from "./dom.js";

const max = (values) => Math.max(...values);
const min = (values) => Math.min(...values);

function stat(label, value) {
	const item = el("div", "stat");
	item.append(el("span", "label", label), el("strong", "", value));
	return item;
}

// ---------------------------------------------------------------
// Overview: overall risk, summary text, main concerns, key numbers
// ---------------------------------------------------------------
export function renderOverview(analysis) {
	const box = $("overview");
	const results = analysis.results || [];
	const risk = analysis.risk || 1;
	const summary = analysis.summary || {};

	const head = el("div", "overview-head");
	head.append(el("div", "risk-score risk-" + risk, String(risk)));
	const text = el("div");
	text.append(el("strong", "risk-title", summary.risk_label || ""), el("p", "", summary.text || ""));
	head.append(text);

	const concerns = el("div", "chips");
	(summary.main_concerns || []).forEach((c) => concerns.append(el("span", "chip", c)));

	const stats = el("div", "stat-grid");
	if (results.length) {
		const first = results[0].time;
		const last = results[results.length - 1].time;
		const w = results.map((r) => r.weather);
		stats.append(
			stat("Start", formatTime(first)),
			stat("Arrival", formatTime(last, first)),
			stat("Duration", formatDuration(toDate(last) - toDate(first))),
			stat("Checked points", String(results.length)),
			stat("Points with risk", String(summary.elevated_points ?? results.filter((r) => r.risk > 1).length)),
			stat("Temperature", Math.round(min(w.map((x) => x.temperature))) + " to " + Math.round(max(w.map((x) => x.temperature))) + " °C"),
			stat("Max. rain probability", max(w.map((x) => x.precipitation_probability)) + " %"),
			stat("Max. gusts", Math.round(max(w.map((x) => x.wind_gusts))) + " km/h")
		);
	}
	box.replaceChildren(head, concerns, stats);
}

// ---------------------------------------------------------------
// Risk along the route over time (+ elevation, if the points have "ele")
// ---------------------------------------------------------------
export function renderTimeline(results) {
	const box = $("timeline");
	if (results.length < 2) {
		box.replaceChildren(el("p", "muted", "Not enough points for a timeline."));
		return;
	}
	const W = 600, H = 150, PAD = 8, STRIP = 16;
	const times = results.map((r) => toDate(r.time).getTime());
	const t0 = times[0], t1 = times[times.length - 1] || t0 + 1;
	const x = (t) => PAD + ((t - t0) / (t1 - t0 || 1)) * (W - 2 * PAD);

	const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Risk and elevation along the route over time" });

	// Elevation area (only if the points carry an elevation)
	const withEle = results.filter((r) => typeof r.ele === "number");
	let eleText = "";
	if (withEle.length >= 2) {
		const eles = withEle.map((r) => r.ele);
		const minE = min(eles), maxE = max(eles), range = maxE - minE || 1;
		const top = PAD, bottom = H - STRIP - PAD * 2;
		const y = (e) => bottom - ((e - minE) / range) * (bottom - top);
		const pts = withEle.map((r) => x(toDate(r.time).getTime()).toFixed(1) + "," + y(r.ele).toFixed(1));
		const firstX = x(toDate(withEle[0].time).getTime()), lastX = x(toDate(withEle[withEle.length - 1].time).getTime());
		svg.append(svgEl("polygon", {
			points: [firstX + "," + bottom, ...pts, lastX + "," + bottom].join(" "),
			fill: "#c9d8ea", stroke: "#1d5fa8", "stroke-width": 2,
		}));
		eleText = Math.round(minE) + "–" + Math.round(maxE) + " m";
	}

	// Risk strip: one segment per point, up to the next point
	results.forEach((r, i) => {
		const start = x(times[i]);
		const end = i < results.length - 1 ? x(times[i + 1]) : W - PAD;
		const rect = svgEl("rect", {
			x: start.toFixed(1), y: H - STRIP - PAD, width: Math.max(1, end - start).toFixed(1), height: STRIP,
			fill: RISK_COLORS[r.risk - 1],
		});
		const title = svgEl("title", {});
		title.textContent = formatTime(r.time, results[0].time) + " · risk " + r.risk + (r.reasons.length ? " · " + r.reasons.join(", ") : "");
		rect.append(title);
		svg.append(rect);
	});

	const axis = el("div", "axis");
	axis.append(
		el("span", "", formatTime(results[0].time)),
		el("span", "", eleText),
		el("span", "", formatTime(results[results.length - 1].time, results[0].time))
	);
	box.replaceChildren(svg, axis);
}

// ---------------------------------------------------------------
// Warnings: consecutive points with the same risk and reasons are merged into one time range
// ---------------------------------------------------------------
function groupWarnings(results) {
	const groups = [];
	for (const r of results) {
		const key = r.risk + "|" + r.reasons.join(",");
		const last = groups[groups.length - 1];
		if (r.risk > 1 && last && last.key === key) last.points.push(r);
		else if (r.risk > 1) groups.push({ key, risk: r.risk, reasons: r.reasons, points: [r] });
		else groups.push(null); // a safe point ends the current range
	}
	return groups.filter(Boolean);
}

export function renderWarnings(results) {
	const list = $("warnings");
	const groups = groupWarnings(results);
	if (!groups.length) {
		list.replaceChildren(el("li", "muted", "No elevated risk along the route."));
		return;
	}
	const ref = results[0].time;
	list.replaceChildren(...groups.map((g) => {
		const from = g.points[0].time, to = g.points[g.points.length - 1].time;
		const w = g.points.map((p) => p.weather);
		const descriptions = [...new Set(w.map((x) => x.description).filter(Boolean))].join(", ");
		const details = [
			descriptions,
			Math.round(min(w.map((x) => x.temperature))) + " to " + Math.round(max(w.map((x) => x.temperature))) + " °C",
			"rain up to " + max(w.map((x) => x.precipitation_probability)) + " %",
			"gusts up to " + Math.round(max(w.map((x) => x.wind_gusts))) + " km/h",
		].filter(Boolean).join(" · ");

		const li = el("li");
		const top = el("div", "warning-head");
		top.append(
			riskBadge(g.risk),
			el("strong", "", from === to ? formatTime(from, ref) : formatTime(from, ref) + " – " + formatTime(to, ref)),
			el("span", "", g.reasons.join(", "))
		);
		li.append(top, el("span", "muted", details));
		return li;
	}));
}

export function renderRaw(output) {
	$("raw").textContent = JSON.stringify(output, null, 2);
}

export function clearViews() {
	$("overview").replaceChildren();
	$("timeline").replaceChildren(el("p", "muted", "No data yet."));
	$("warnings").replaceChildren(el("li", "muted", "No data yet."));
	$("raw").textContent = "No data yet.";
}
