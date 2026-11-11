// Small DOM and formatting helpers

export const $ = (id) => document.getElementById(id);

export function el(tag, className, text) {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

export function svgEl(tag, attributes) {
	const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
	for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
	return node;
}

// Risk levels 1-5, labels as used by the risk analyzer
export const RISK_LABELS = ["No risk", "Low risk", "Moderate risk", "High risk", "Very high risk"];
export const RISK_COLORS = ["#2e7d32", "#7cb342", "#f2b705", "#ef6c00", "#c62828"];

export function riskBadge(risk, text) {
	return el("span", "risk-badge risk-" + risk, text ?? risk + " · " + RISK_LABELS[risk - 1]);
}

// "2026-11-11T08:12:02" (local time from the parser) -> Date
export const toDate = (time) => new Date(time);

const pad = (n) => String(n).padStart(2, "0");

// "08:12", or "12.11. 08:12" if the day differs from the reference day
export function formatTime(time, referenceTime) {
	const d = toDate(time);
	const hm = pad(d.getHours()) + ":" + pad(d.getMinutes());
	if (referenceTime && toDate(referenceTime).toDateString() === d.toDateString()) return hm;
	return pad(d.getDate()) + "." + pad(d.getMonth() + 1) + ". " + hm;
}

export function formatDuration(ms) {
	const minutes = Math.round(ms / 60000);
	return Math.floor(minutes / 60) + " h " + pad(minutes % 60) + " min";
}

// Date -> value for <input type="datetime-local"> ("YYYY-MM-DDTHH:mm")
export function toInputValue(d) {
	return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
}
