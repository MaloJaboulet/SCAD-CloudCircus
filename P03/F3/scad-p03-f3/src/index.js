/**
 * Replace letter with corresponding number in the text.
 * The function should return the modified text.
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

		const letterToNumber = (char) => {
			const lowerChar = char.toLowerCase();
			switch (lowerChar) {
				case "a":
					return "4";
				case "b":
					return "8";
				case "e":
					return "3";
				case "g":
					return "9";
				case "i":
					return "1";
				case "o":
					return "0";
			}

			return char;
		}

		const modifiedText = data.text.split("").map(letterToNumber).join("");

		return Response.json({
			text: modifiedText
		});
	},
};
