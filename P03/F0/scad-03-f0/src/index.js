function removeHtmlTags(text) {
	return text.replace(/<[^>]*>/g, "");
}

export default {
	async fetch(request) {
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

		data.text = removeHtmlTags(data.text);

		if (data.text.trim() === "") {
			return Response.json(
				{error: "Text must not contain only whitespace"},
				{status: 400}
			);
		}

		if (data.text.length > 10000) {
			return Response.json(
				{error: "Text is too long"},
				{status: 400}
			);
		}

		return Response.json({
			text: data.text,
			valid: true
		});
	},
};
