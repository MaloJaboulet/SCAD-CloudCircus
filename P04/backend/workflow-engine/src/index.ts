import {
	WorkflowEntrypoint,
	WorkflowEvent,
	WorkflowStep,
} from "cloudflare:workers";
import type { WorkflowStepConfig } from "cloudflare:workers";

type Env = {
	WORKFLOW: Workflow;
	PARSER: Fetcher;
	SUBSETTER: Fetcher;
	PARSER_URL: string;
	SUBSETTER_URL: string;
	WEATHER_URL: string;
};

type Params = {
	key: string;
	startTime: string;
	paceKmh: number;
	limitAwareness: boolean;
};

type StepResult = Record<string, string | number | boolean | null>;

const retry = {
	retries: { limit: 3, delay: "5 seconds", backoff: "exponential" as const },
	timeout: "2 minutes",
} satisfies WorkflowStepConfig;

export class RouteSafeWorkflow extends WorkflowEntrypoint<Env, Params> {
	async run(event: WorkflowEvent<Params>, step: WorkflowStep) {

		// Receiver
		const fileReceiver = await step.do("File Receiver", retry, async () => {
			return event.payload as unknown as StepResult;
		});

		// Parser
		const parsed = await step.do("Parser", retry, async () => {
			const res = await this.env.PARSER.fetch(this.env.PARSER_URL, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ key: event.payload.key }),
			});
			if (!res.ok) throw new Error(`Parser failed: ${res.status} Message: ${await res.text()}`);
			return (await res.json()) as StepResult;
		});

		// Subsetter
		const subset = await step.do("Subsetter", retry, async () => {
			const res = await this.env.SUBSETTER.fetch(this.env.SUBSETTER_URL, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(parsed),
			});
			if (!res.ok) throw new Error(`Subsetter failed: ${res.status} Message: ${await res.text()}`);
			return (await res.json()) as StepResult;
		});

		// Weather
		const weather = await step.do("Weather", retry, async () => {
			const headers: Record<string, string> = {
				"Content-Type": "application/json",
			};

			const res = await fetch(this.env.WEATHER_URL, {
				method: "POST",
				headers,
				body: JSON.stringify(subset),
			});
			if (!res.ok) throw new Error(`Weather failed: ${res.status} Message: ${await res.text()}`);
			return (await res.json()) as StepResult;
		});

		// Analyzer
		return await step.do("Analyzer (final)", retry, async () => {
			// call whatever A is, then return the result
			return { done: true, subset, weather };
		});
	}
}

export default {
	async fetch(req: Request, env: Env) {
		const url = new URL(req.url);

		if (req.method === "POST" && url.pathname === "/start") {
			const instance = await env.WORKFLOW.create({ params: await req.json() });
			return Response.json({ id: instance.id });
		}

		if (url.pathname === "/status") {
			const instance = await env.WORKFLOW.get(url.searchParams.get("id")!);
			return Response.json(await instance.status());
		}
		return new Response("Not found", { status: 404 });
	},
} satisfies ExportedHandler<Env>;
