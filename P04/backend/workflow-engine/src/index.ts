import {
	WorkflowEntrypoint,
	WorkflowEvent,
	WorkflowStep,
} from "cloudflare:workers";

/**
 * Welcome to Cloudflare Workers! This is your first Workflows application.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your Workflow in action
 * - Run `npm run deploy` to publish your application
 *
 * Learn more at https://developers.cloudflare.com/workflows
 */

type Env = {
	WORKFLOW: Workflow;
	PA_FN: Fetcher;
	EXTERNAL_URL: string;
	EXTERNAL_TOKEN: string;
};

type Params = {
	email: string;
	metadata: Record<string, string>;
};

const retry = {
	retries: { limit: 3, delay: "5 seconds", backoff: "exponential" as const },
	timeout: "2 minutes",
};

export class MyWorkflow extends WorkflowEntrypoint<Env, Params> {
	async run(event: WorkflowEvent<Params>, step: WorkflowStep) {
		// Receiver
		const fileReceiver = await step.do("File Receiver", retry, async () => {
			const res = await this.env.PA_FN.fetch("https://pa/run", {
				method: "POST",
				body: JSON.stringify(fileReceiver),
			});
			if (!res.ok) throw new Error(`File Receiver failed: ${res.status}`);
			return await res.json();
		});

		// Parser
		const pa = await step.do("PA (worker)", retry, async () => {
			const res = await this.env.PA_FN.fetch("https://pa/run", {
				method: "POST",
				body: JSON.stringify(fileReceiver),
			});
			if (!res.ok) throw new Error(`PA failed: ${res.status}`);
			return await res.json();
		});

		// Subsetter
		const sub = await step.do("Subsetter", retry, async () => {
			const res = await this.env.PA_FN.fetch("https://pa/run", {
				method: "POST",
				body: JSON.stringify(fileReceiver),
			});
			if (!res.ok) throw new Error(`Subsetter failed: ${res.status}`);
			return await res.json();
		});

		// Weather: external cloud function (e.g. Google Cloud), over HTTPS
		const weather = await step.do("W (external)", retry, async () => {
			const res = await fetch(this.env.EXTERNAL_URL, {
				method: "POST",
				headers: {
					Authorization: `Bearer ${this.env.EXTERNAL_TOKEN}`,
					"Idempotency-Key": `${event.instanceId}-W`,
				},
				body: JSON.stringify(sub),
			});
			if (!res.ok) throw new Error(`Weather failed: ${res.status}`);
			return await res.json();
		});

		// Analyzer
		return await step.do("A (final)", retry, async () => {
			// call whatever A is, then return the result
			return { done: true, weather };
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
