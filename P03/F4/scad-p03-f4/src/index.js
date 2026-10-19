/**
 * Counts the number of words in each sentence of a given text.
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

		const dataSplitInSentences = data.text
			.split(/[.!?]+/)
			.map((sentence) => sentence.trim())
			.filter(Boolean);

		const numberOfWordsPerSentence = dataSplitInSentences.map(
			(sentence) => sentence.split(/\s+/).length
		);

		return Response.json({
			text: data.text,
			numberOfWordsPerSentence: numberOfWordsPerSentence,
		});
	},
};
