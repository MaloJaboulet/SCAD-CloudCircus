const workflowUrl = "https://scad-p03-workflow-engine.widmele2.workers.dev/";
const textPayload = "Far far away, behind the word mountains, far from the countries Vokalia and Consonantia, there live the blind texts. Separated they live in Bookmarksgrove right at the coast of the Semantics, a large language ocean. A small river named Duden flows by their place and supplies it with the necessary regelialia. It is a paradisematic country, in which roasted parts of sentences fly into your mouth. Even the all-powerful Pointing has no control about the blind texts it is an almost unorthographic life.";

const workflow = {
	order: ["f0", "f1", "f2", "f3", "f4", "f5"],
	functions: {
		f0: "https://scad-03-f0.martiel3.workers.dev/",
		f1: "https://scad-03-f1.martiel3.workers.dev/",
		f2: "https://scad-03-f2.martiel3.workers.dev/",
		f3: "https://scad-p03-f3.jaboumal.workers.dev/",
		f4: "https://scad-p03-f4.jaboumal.workers.dev/",
		f5: "https://scad-p03-f5.jaboumal.workers.dev/"
	},
	prewarm: false, // options: false | "all" | "horizon"
	payload: textPayload
};

async function main() {
	const response = await fetch(workflowUrl, {
		method: "POST",
		headers: {"content-type": "application/json"},
		body: JSON.stringify(workflow),
	});

	const responseText = await response.text();
	let responseBody;

	try {
		responseBody = JSON.parse(responseText);
	} catch {
		responseBody = responseText;
	}

	console.log(`HTTP ${response.status}`);
	console.log(JSON.stringify(responseBody, null, 2));

	if (!response.ok) {
		throw new Error(`Workflow request failed with HTTP ${response.status}.`);
	}
}

main().catch((error) => {
	console.error("Request failed:", error.message);
	process.exit(1);
});
