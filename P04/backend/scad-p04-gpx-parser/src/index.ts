import { gpx } from "@tmcw/togeojson";
import { Document, DOMParser } from '@xmldom/xmldom';

const MAX_FILE_BYTES = 50 * 1024 * 1024;

interface Env {
	GPX_STORAGE_URL: string;
	GPX_STORAGE_TOKEN: string;
}

interface ParseRequest {
	key?: unknown;
}

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json; charset=utf-8" },
	});
}

function isValidGpx(doc: Document): boolean {
	const root = doc.documentElement;
	if (!root || (root.localName || root.tagName).toLowerCase() !== "gpx") {
		return false;
	}

	if (doc.getElementsByTagName("parsererror").length > 0) {
		return false;
	}

	const tracks = doc.getElementsByTagName("trk").length;
	const routes = doc.getElementsByTagName("rte").length;
	const waypoints = doc.getElementsByTagName("wpt").length;

	return tracks > 0 || routes > 0 || waypoints > 0;
}

export default {
	async fetch(request, env: Env): Promise<Response> {
		if (request.method !== "POST") {
			return jsonResponse({ error: "Only POST requests are supported." }, 405);
		}

		let payload: ParseRequest;
		try {
			payload = await request.json<ParseRequest>();
		} catch {
			return jsonResponse({ error: "The request body must be JSON." }, 400);
		}

		if (typeof payload.key !== "string" || payload.key.length === 0) {
			return jsonResponse({ error: "A non-empty R2 object key is required." }, 400);
		}

		let fileUrl: URL;
		try {
			fileUrl = new URL(payload.key, `${env.GPX_STORAGE_URL.replace(/\/+$/, "")}/`);
		} catch {
			return jsonResponse({ error: "The configured GPX storage URL is invalid." }, 500);
		}

		const fileResponse = await fetch(fileUrl, {
			headers: { Authorization: `Bearer ${env.GPX_STORAGE_TOKEN}` },
		});

		if (fileResponse.status === 404) {
			return jsonResponse({ error: "The requested GPX file was not found." }, 404);
		}

		if (!fileResponse.ok) {
			return jsonResponse({ error: "The GPX file could not be retrieved." }, 502);
		}

		const contentLength = Number(fileResponse.headers.get("content-length"));
		if (Number.isFinite(contentLength) && contentLength > MAX_FILE_BYTES) {
			return jsonResponse({ error: "The file is too large (max 50 MB)." }, 413);
		}

		try {
			const xmlText = await fileResponse.text();
			if (new TextEncoder().encode(xmlText).byteLength > MAX_FILE_BYTES) {
				return jsonResponse({ error: "The file is too large (max 50 MB)." }, 413);
			}

			const parser = new DOMParser();
			const doc = parser.parseFromString(xmlText, "text/xml");

			if (!isValidGpx(doc)) {
				return jsonResponse({ valid: false, error: "The uploaded file is not a valid GPX file." }, 400);
			}

			const geoJson = gpx(doc);
			const coordinates = geoJson.features.map((feature: { geometry: { coordinates: any; }; }) => feature.geometry?.coordinates ?? null);

			return jsonResponse({
				valid: true,
				tracks: doc.getElementsByTagName("trk").length,
				routes: doc.getElementsByTagName("rte").length,
				waypoints: doc.getElementsByTagName("wpt").length,
				features: geoJson.features.length,
				coordinates,
			});
		} catch {
			return jsonResponse({ valid: false, error: "The uploaded file is not a valid GPX file." }, 400);
		}
	},
} satisfies ExportedHandler<Env>;
