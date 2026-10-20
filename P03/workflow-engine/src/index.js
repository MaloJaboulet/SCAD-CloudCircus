const jsonHeaders = { "content-type": "application/json" };
/*
{
  "order": [f0, f1, f2],
  "functions": {
    "f0": "https://example.com/f0",
    "f1": "https://example.com/f1",
    "f2": "https://example.com/f2"
  },
  "prewarm": true,
  "payload": "Text payload"
}

prewarm options: false (default) | all | horizon
*/


function parseRequest(body) {
	const order = body.order;
	const functions = body.functions;
	const prewarm = body.prewarm;
	const payload = body.payload;

	if (!Array.isArray(order)) {
		throw new Error("The order must be an array.");
	}

	if (order.length == 0) {
		throw new Error("The order must contain at least one function.");
	}

	if (!functions || typeof functions !== "object") {
		throw new Error("The function mapping must be an object.");
	}

	for (const functionName of order) {
		if (typeof functions[functionName] !== "string" || functions[functionName].length === 0) {
			throw new Error(`No endpoint is configured for function "${functionName}".`);
		}
		try {
			new URL(functions[functionName]);
		} catch {
			throw new Error(`The endpoint for function "${functionName}" is not a valid URL.`);
		}
	}

	if (prewarm !== undefined && prewarm !== false && prewarm !== "all" && prewarm !== "horizon") {
		throw new Error("The prewarm option must be false, 'all', or 'horizon'.");
	}

	if (payload === undefined || payload === null) {
		throw new Error("The payload is required.");
	}

	return {
		order: order,
		functions: functions,
		prewarm: prewarm,
		payload: payload
	};
}

async function readOutput(response) {
	const raw = await response.text();
	if (!raw) return null;
	try {
		return JSON.parse(raw);
	} catch {
		return raw;
	}
}

async function prewarmFunctions(order, endpoints) {
	await Promise.all(order.map((functionName) => prewarmFunction(functionName, endpoints[functionName])));
}

async function prewarmFunction(functionName, endpoint) {
	try {
		const response = await fetch(endpoint, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({"text": ""}),
		});
		if (!response.ok) {
			throw new Error(`HTTP ${response.status}.`);
		}
	} catch (error) {
		throw {
			functionName,
			reason: `Prewarming failed: ${error instanceof Error ? error.message : String(error)}`,
			durationMs: 0,
		};
	}
}

async function invokeFunction(functionName, endpoint, payload) {
	const startedAt = performance.now();
	try {
		const response = await fetch(endpoint, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({"text": payload}),
		});

		const output = await readOutput(response);
		if (!response.ok) {
			throw new Error(`HTTP ${response.status}: ${output.raw || response.statusText}`);
		}

		return {
			output,
			durationMs: performance.now() - startedAt,
		};
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		throw {
			functionName,
			reason,
			durationMs: performance.now() - startedAt,
		};
	}
}

async function runWorkflow(event) {
	if (event.prewarm === "all") {
		await prewarmFunctions(event.order, event.functions);
	}

	let payload = event.payload;
	const stats = [];

	for (let index = 0; index < event.order.length; index += 1) {
		const functionName = event.order[index];
		const nextFunctionName = event.order[index + 1];
		const nextPrewarm = event.prewarm === "horizon" && nextFunctionName
			? prewarmFunction(nextFunctionName, event.functions[nextFunctionName])
			: null;

		try {
			const executionResult = await invokeFunction(functionName, event.functions[functionName], payload);
			stats.push({
				function: functionName,
				durationMs: executionResult.durationMs,
			});
			payload = executionResult.output.text;

			if (nextPrewarm) {
				await nextPrewarm;
			}
		} catch (error) {
			throw { ...error, stats };
		}
	}

	return { output: payload, stats };
}

function errorResponse(status, error, stats = []) {
	return new Response(JSON.stringify({ error, stats }), {
		status,
		headers: jsonHeaders,
	});
}

export default {
	async fetch(request) {
		if (request.method !== "POST") {
			return errorResponse(405, "Only POST requests are supported.");
		}

		let event;
		try {
			event = parseRequest(await request.json());
		} catch (error) {
			const reason = error instanceof SyntaxError
				? "Request body must be valid JSON."
				: error.message;
			return errorResponse(400, reason);
		}

		try {
			const result = await runWorkflow(event);
			return new Response(JSON.stringify(result), { headers: jsonHeaders });
		} catch (error) {
			if (error.functionName) {
				return errorResponse(502, {
					function: error.functionName,
					reason: error.reason,
				}, [...(error.stats || []), {
					function: error.functionName,
					durationMs: error.durationMs,
				}]);
			}
			return errorResponse(400, error.message || String(error));
		}
	},
};

export {
	invokeFunction,
	parseRequest,
	runWorkflow
};
