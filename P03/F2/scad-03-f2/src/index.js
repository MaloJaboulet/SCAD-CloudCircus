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

		if (data.text.trim() === "") {
			return new Response(null, {status: 200});
		}

		const words = data.text.trim().split(/\s+/);
		const wordCount = words.length;

		return Response.json({
			text: data.text,
			wordCount: wordCount
		});
	},
};
