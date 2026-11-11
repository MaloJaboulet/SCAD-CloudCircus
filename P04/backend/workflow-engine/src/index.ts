import {
	WorkflowEntrypoint,
	WorkflowEvent,
	WorkflowStep,
} from "cloudflare:workers";
import type { WorkflowStepConfig } from "cloudflare:workers";
import { AwsClient } from "aws4fetch";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Env = {
	WORKFLOW: Workflow;

	// Service bindings
	PARSER: Fetcher;
	SUBSETTER: Fetcher;

	// Endpoint URLs
	PARSER_URL: string;
	SUBSETTER_URL: string;
	WEATHER_URL: string;
	FILE_RECEIVER_URL: string;
	ANALYZER_URL: string;

	R2_BUCKET_URL: string;
	R2_ACCESS_KEY_ID: string;
	R2_SECRET_ACCESS_KEY: string;
};

type Params = {
	key: string;
	startTime: string;
	paceKmh: number;
	limitAwareness: boolean;
};

type StepResult = Record<string, string | number | boolean | null>;

/** The file receiver returns `false` when the file exceeds the size limit. */
type FileReceiverResult = StepResult | false;

// ---------------------------------------------------------------------------
// Shared configuration and helpers
// ---------------------------------------------------------------------------

const STEP_CONFIG = {
	retries: { limit: 3, delay: "5 seconds", backoff: "exponential" as const },
	timeout: "2 minutes",
} satisfies WorkflowStepConfig;

/** Anything with a `fetch` method: a service binding or the public internet. */
type HttpTarget = Pick<Fetcher, "fetch">;

const publicInternet: HttpTarget = {
	fetch: (input, init) => fetch(input, init),
};

/**
 * POSTs `body` as JSON and returns the parsed JSON response.
 * Throws a descriptive error on a non-2xx status so the workflow step retries.
 */
async function postJson<T>(
	label: string,
	target: HttpTarget,
	url: string,
	body: unknown,
): Promise<T> {
	const res = await target.fetch(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});

	if (!res.ok) {
		throw new Error(`${label} failed: ${res.status} Message: ${await res.text()}`);
	}
	return (await res.json()) as T;
}

/**
 * Deletes an object from the external R2 bucket through its S3-compatible API.
 * Deleting a key that does not exist succeeds, so this is safe to retry.
 */
async function deleteR2Object(env: Env, key: string): Promise<void> {
	const client = new AwsClient({
		accessKeyId: env.R2_ACCESS_KEY_ID,
		secretAccessKey: env.R2_SECRET_ACCESS_KEY,
		service: "s3",
		region: "auto",
	});

	const encodedKey = key.split("/").map(encodeURIComponent).join("/");
	const res = await client.fetch(`${env.R2_BUCKET_URL}/${encodedKey}`, { method: "DELETE" });

	if (!res.ok) {
		throw new Error(`R2 delete failed: ${res.status} Message: ${await res.text()}`);
	}
}

// ---------------------------------------------------------------------------
// Workflow
// ---------------------------------------------------------------------------

export class RouteSafeWorkflow extends WorkflowEntrypoint<Env, Params> {
	async run(event: WorkflowEvent<Params>, step: WorkflowStep) {
		try {
			return await this.processFile(event.payload, step);
		} finally {
			// Runs on success, early return and failure alike.
			await this.deleteFile(event.payload.key, step);
		}
	}

	/** Runs the processing pipeline: receive, parse, subset, weather, analyze. */
	private async processFile(
		{ key, startTime, paceKmh, limitAwareness }: Params,
		step: WorkflowStep,
	) {
		const { env } = this;

		const fileReceiver = await step.do("File Receiver", STEP_CONFIG, () =>
			postJson<FileReceiverResult>("File Receiver", publicInternet, env.FILE_RECEIVER_URL, {
				key,
				enabled: limitAwareness,
			}),
		);

		if (fileReceiver === false) {
			return { message: "File is too big and exceeds the limit." };
		}

		const parsed = await step.do("Parser", STEP_CONFIG, () =>
			postJson<StepResult>("Parser", env.PARSER, env.PARSER_URL, {
				key,
				startTime,
				paceKmh,
			}),
		);

		const subset = await step.do("Subsetter", STEP_CONFIG, () =>
			postJson<StepResult>("Subsetter", env.SUBSETTER, env.SUBSETTER_URL, parsed),
		);

		const weather = await step.do("Weather", STEP_CONFIG, () =>
			postJson<StepResult>("Weather", publicInternet, env.WEATHER_URL, subset),
		);

		const analysis = await step.do("Analyzer", STEP_CONFIG, () =>
			postJson<StepResult>("Risk analyzer", publicInternet, env.ANALYZER_URL, weather),
		);

		return {
			message: "Workflow completed successfully.",
			result: analysis,
		};
	}

	/**
	 * Deletes the uploaded file. A cleanup failure is logged but never thrown,
	 * so it cannot mask the workflow's real result or original error.
	 */
	private async deleteFile(key: string, step: WorkflowStep) {
		try {
			await step.do("File Cleanup", STEP_CONFIG, () => deleteR2Object(this.env, key));
		} catch (error) {
			console.error(`Could not delete file "${key}":`, error);
		}
	}
}

// ---------------------------------------------------------------------------
// HTTP handlers
// ---------------------------------------------------------------------------

async function startWorkflow(req: Request, env: Env): Promise<Response> {
	const instance = await env.WORKFLOW.create({ params: await req.json() });
	return Response.json({ id: instance.id });
}

async function getWorkflowStatus(url: URL, env: Env): Promise<Response> {
	const id = url.searchParams.get("id");
	if (!id) {
		return new Response("Missing 'id' query parameter", { status: 400 });
	}

	const instance = await env.WORKFLOW.get(id);
	return Response.json(await instance.status());
}

export default {
	async fetch(req: Request, env: Env) {
		const url = new URL(req.url);

		if (req.method === "POST" && url.pathname === "/start") {
			return startWorkflow(req, env);
		}
		if (url.pathname === "/status") {
			return getWorkflowStatus(url, env);
		}
		return new Response("Not found", { status: 404 });
	},
} satisfies ExportedHandler<Env>;
