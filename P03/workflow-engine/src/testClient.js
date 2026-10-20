const workflowUrl = "https://scad-p03-workflow-engine.widmele2.workers.dev/";
const textPayload = "Text payload";

const workflow = {
	order: ["f0", "f1", "f2", "f3", "f4"],
	functions: {
		f0: "https://scad-03-f0.martiel3.workers.dev/",
		f1: "https://scad-03-f1.martiel3.workers.dev/",
        f2: "https://scad-03-f2.martiel3.workers.dev/",
        f3: "https://scad-p03-f3.jaboumal.workers.dev/",
        f4: "https://scad-p03-f4.jaboumal.workers.dev/"
	},
	prewarm: false, // options: false | "all" | "horizon"
	payload: textPayload
};

async function main() {
	const response = await fetch(workflowUrl, {
		method: "POST",
		headers: { "content-type": "application/json" },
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
