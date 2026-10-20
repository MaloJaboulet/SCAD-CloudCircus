const workflowUrl = "https://example.com/workflow";
const textPayload = "Text payload";

const workflow = {
	order: ["f0", "f1", "f2", "f3", "f4", "f5"],
	functions: {
		f0: "https://example.com/f0",
		f1: "https://example.com/f1",
        f2: "https://example.com/f2",
        f3: "https://example.com/f3",
        f4: "https://example.com/f4",
        f5: "https://example.com/f5"
	},
	prewarm: "horizon",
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
