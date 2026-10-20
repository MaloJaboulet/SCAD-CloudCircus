/**
 * Sort words alphabetically in a sentence.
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



		const textSorted = data.text.split(" ").sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })).join(" ");

		return Response.json({
			text: textSorted,
		});
	},
};
