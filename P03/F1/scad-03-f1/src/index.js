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

		data.text = data.text.toLowerCase();

		return Response.json({
			text: data.text,
			valid: true
		});
	},
};
