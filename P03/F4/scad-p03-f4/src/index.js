/**
 * Flip the letters in a string upside down. For example, "hello" becomes "ɥǝʃʃo".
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

		const upsideDownMap = {
			a: "ɐ",
			b: "q",
			c: "ɔ",
			d: "p",
			e: "ǝ",
			f: "ɟ",
			g: "ƃ",
			h: "ɥ",
			i: "ᴉ",
			j: "ɾ",
			k: "ʞ",
			l: "l",
			m: "ɯ",
			n: "u",
			o: "o",
			p: "d",
			q: "b",
			r: "ɹ",
			s: "s",
			t: "ʇ",
			u: "n",
			v: "ʌ",
			w: "ʍ",
			x: "x",
			y: "ʎ",
			z: "z",
		};

		const flippedText = data.text
			.split("")
			.reverse()
			.map((char) => upsideDownMap[char.toLowerCase()] || char)
			.join("");

		return Response.json({
			text: flippedText
		});

	},
};
