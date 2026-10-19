/**
 * Counts the average length of words in a given text.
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

		const words = data.text.split(/\s+/);
		const totalWordLength = words.reduce(
			(total, word) => total + Array.from(word).length,
			0
		);

		const averageWordLength = totalWordLength / words.length;

		return Response.json({
			text: data.text,
			averageWordLength: averageWordLength,
		});
	},
};
