/**
 * Accepts a JSON request containing a text string and validates it.
 * An empty string is treated as a prewarming request.
 *
 * @param {Request} request - HTTP request containing a JSON body with a "text" field.
 * @returns {Promise<Response>} Returns HTTP 200 for prewarming or valid text,
 *                              and HTTP 400 if the JSON is invalid or text is not a string.
 */
export default {
	async fetch(request, env, ctx) {
		let data;

		try {
			data = await request.json();
		} catch {
			return Response.json(
				{error: "Invalid JSON"},
				{status: 400}
			);
		}

		if (data.text === "") {
			return new Response(null, {status: 200});
		}

		if (typeof data.text !== "string") {
			return Response.json(
				{error: "Text must be a string"},
				{status: 400}
			);
		}

		return Response.json({
			text: data.text,
			valid: true
		});
	},
};
