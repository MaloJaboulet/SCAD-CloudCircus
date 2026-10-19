/**
 * Take JSON payload with a text field and return the most common word in the text.
 * If two or more words are tied for the most common, return all of them.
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

		const words = new Map();
		const dataSplitInWords = data.text.split(/\s+/);

		for (const word of dataSplitInWords) {
			if (words.has(word)) {
				words.set(word, words.get(word) + 1);
			} else {
				words.set(word, 1);
			}
		}

		let mostCommonWords = [];
		let mostCommonWordCount = 0;
		for (const [word, count] of words) {
			if (count > mostCommonWordCount) {
				mostCommonWords = [word];
				mostCommonWordCount = count;
			} else if (count === mostCommonWordCount) {
				mostCommonWords.push(word);
			}
		}

		return Response.json({
			text: data.text,
			mostCommonWord: mostCommonWords,
		});
	},
};
