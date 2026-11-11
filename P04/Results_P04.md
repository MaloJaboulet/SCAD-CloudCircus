# P04 - RouteSafe

RouteSafe checks the weather risk of a hiking route. The user uploads a GPX file, sets a start time and a hiking pace.
The app then shows a risk score (1-5), a map and a short summary.

## Technical Setup

The app has 7 microservices: 5 functions on Cloudflare and 2 containers on Google Cloud Run and APPUiO. The table
gives a short overview of each service. The architecture diagram shows how the services talk to each other, and the
workflow diagram shows the steps for one analysis.

### Dependencies

- **Cloudflare R2**: stores the uploaded GPX file
- **Open-Meteo**: external weather API

### Languages

- TypeScript: parser, subsetter, workflow engine
- JavaScript (Node.js): weather, risk analyzer, receiver, frontend

### Microservices

Each service does only one task. The heavy work is done by the functions, the containers are in front of them.

| Service         | Type                      | Provider         | Task                                         |
|-----------------|---------------------------|------------------|----------------------------------------------|
| frontend        | container (long-running)  | APPUiO           | web page, uploads GPX to R2, starts workflow |
| receiver        | container (short-running) | Google Cloud Run | checks if the file is too big (R1)           |
| workflow-engine | function                  | Cloudflare       | calls all steps in order                     |
| gpx-parser      | function                  | Cloudflare       | reads GPX from R2, calculates time per point |
| gpx-subsetter   | function                  | Cloudflare       | reduces the points (default 50)              |
| weather         | function                  | Cloudflare       | gets weather for every point from Open-Meteo |
| risk-analyzer   | function                  | Cloudflare       | calculates the risk score                    |

### Architecture

The diagram shows the three providers as boxes. Solid arrows are calls between services, dotted arrows are accesses to
the R2 bucket.

```mermaid
flowchart LR
	User(["User / Browser"])

	subgraph APPUiO["APPUiO / OpenShift (Geneva)"]
		FE["Frontend<br/>long-running container"]
	end

	subgraph GCP["Google Cloud Run (europe-west1)"]
		RC["Receiver<br/>short-running container"]
	end

	subgraph CF["Cloudflare"]
		WF["Workflow Engine<br/>Cloudflare Workflows"]
		P["GPX Parser"]
		W["Weather"]
		S["GPX Subsetter"]
		R2[("R2 Bucket<br/>GPX files")]
		A["Risk Analyzer"]
	end

	OM["Open-Meteo API"]
	User --> FE
	FE .-> R2
	FE --> WF
	WF --> RC
	RC .-> R2
	WF --> P
	P .-> R2
	WF --> S
	WF --> W
	W --> OM
	WF --> A
	WF .-> R2
```

### Workflow

The workflow runs the steps one after another. If R1 is on and the file is too big, it stops early. If a step fails, it
is retried. At the end the file is always deleted from R2, no matter if the run was successful or not.

```mermaid
flowchart TD
	Start(["Frontend: POST /start<br/>key, startTime, paceKmh, limitAwareness"]) --> Recv
	Recv["Step 1: File Receiver"] --> R1{"R1 on?"}
	R1 -- " no " --> Parse["Step 2: Parser<br/>read GPX from R2, add time per point"]
	R1 -- " yes " --> Check{"size too large/<br/>parse time too long?"}
	Check -- " no " --> Parse
	Check -- " yes " --> Stop["return 'File is too big<br/>and exceeds the limit.'"]
	Parse --> Sub["Step 3: Subsetter<br/>reduce to max. 50 points"]
	Sub --> Weather["Step 4: Weather<br/>forecast from Open-Meteo"]
	Weather --> Analyze["Step 5: Risk Analyzer<br/>risk 1-5 + summary"]
	Analyze --> Done["return result"]
	Recv & Parse & Sub & Weather & Analyze -. " error " .-> Retry{"retry<br/>(max. 3x, 5 s linear,<br/>timeout 2 min)"}
	Retry -. " still failing " .-> Err["workflow errored"]
	Stop --> Clean
	Done --> Clean
	Err --> Clean
	Clean["Step 6: delete file from R2"] --> End(["Frontend polls GET /status<br/>and shows result or error"])
```

## Selected Requirements

- **R1 Limit awareness**: The receiver checks the file size in R2. It estimates the parse time with
  `1 ms + 4 ms per MB`. If this is more than the 10 ms CPU limit of Cloudflare Workers Free (or the file is bigger than
  100 MB), it returns `false` and the workflow stops with a clear message. In the frontend you can switch R1 on/off with
  a checkbox.
- **Managed workflow engine**: We use Cloudflare Workflows instead of a second R. Each step has 3 retries (5 s, linear)
  and a 2 min timeout.

## Complexity

We consider our app to be fairly complex. Initially our plan was to use Cloudflare for all functions and host the containers on APPUiO.
But the requirement to have a short running container forced us to also use Google Cloud as the runtime, since APPUiO doesnt support this.
This makes RouteSafe multi-cloud and cross-region since the components are spread across Belgium (Cloud Run), Switzerland (APPUiO) and Cloudflare edge.
We consider RouteSafe to be cloud-native because it is compromised of several stateless microservices, which allows efficient development and scaling.
The different FaaS and CaaS technologies used combined with object storage and workflows make RouteSafe a mix-tech app. The only consistent part is the
programming language (Javascript/Typescript).

The main complexity arises from having to manage configurations, secrets and accounts for the different providers. This was arguably more challenging
than the actual development of the microservices.

## Reliability

Our app handles the most common problems well. Big files are stopped early by R1, so the parser does not crash at the
CPU limit. If a step fails, the workflow retries it automatically. The uploaded file is always deleted at the end, also
when a step fails.

There are still risks but the requirements for this were out of our scope. We have no failover (R3), so if Cloudflare,
Cloud Run or Open-Meteo is down, the whole app fails. The containers also have no health check or auto-restart (R4).

To be honest, the app is almost overkill for what it does. Checking the weather for a hiking route could be done with
one or two functions. We split it into 7 services on three providers (Cloudflare, Google Cloud and APPUiO), mostly to
fulfil the lab requirements. Every extra service and every extra provider is one more thing that can fail, and it makes
configuration and debugging harder. So the many providers make the app less reliable, not more. R1 and the workflow
retries were worth the effort, because they are cheap and really help.

## Why a Workflow

We used Cloudflare Workflows because the app is a fixed chain of steps. Each step needs the result of the step before:
the parser needs the file, the subsetter needs the parsed points, the weather function needs the subset and the risk
analyzer needs the weather. A workflow is a good fit for this kind of pipeline.

The workflow gives us a lot for free. Every step has its own retries (3x, 5 s, linear) and a timeout of 2 minutes. The
result of a finished step is saved, so after a retry the workflow does not run the earlier steps again. Each run has an
id and a status, so the frontend can start a run and then ask for the status every 2 seconds. This is important,
because one analysis can take longer than a normal HTTP request should wait. With the workflow we can also make
sure that the uploaded file is always deleted, even if a step fails. In the Cloudflare dashboard we can see every step
of every run, which helped a lot with debugging.

Without a workflow, we would need to build all of this ourselves: one function that calls all the others, with our own
retry logic, timeouts, status storage and cleanup. This would be more code and more places for bugs. Another option was
to let each function call the next one directly. But then the functions would depend on each other, and it would be
hard to see where a run failed.

The downside is that we are bound to Cloudflare. The workflow can only run on Cloudflare, and the parser and subsetter
are connected with service bindings, which also only work there.

## Demo Files
These files can be used to test the app. The first three are small and should work fine, the last one is big and will trigger R1 (fail).
- [Alvier.gpx](alvier.gpx)
- [Hohtenn.gpx](hohtenn.gpx)
- [Marmontana.gpx](marmontana.gpx)
- [Switzerland Route 10mb](switzerland_route_10mb.gpx)

## Links

- Frontend: https://scad-p04-routesafe-frontend-scad-p04-team8.apps.exoscale-ch-gva-2-0.appuio.cloud/
- Workflow: https://workflow-engine.jaboumal.workers.dev/
- Docker Hub: https://hub.docker.com/u/martiel3
- Screencast: [Onedrive](https://zhaw-my.sharepoint.com/:v:/g/personal/widmele2_students_zhaw_ch/IQDVM_4nalwIT7n__ZHfjjYgAXnND8doAVRe-D1GZBhKKwY?nav=eyJyZWZlcnJhbEluZm8iOnsicmVmZXJyYWxBcHAiOiJPbmVEcml2ZUZvckJ1c2luZXNzIiwicmVmZXJyYWxBcHBQbGF0Zm9ybSI6IldlYiIsInJlZmVycmFsTW9kZSI6InZpZXciLCJyZWZlcnJhbFZpZXciOiJNeUZpbGVzTGlua0NvcHkifX0&e=qVeN7E)

## AI Declaration

| AI tool             | Purpose        | Application Area                             |
|---------------------|----------------|----------------------------------------------|
| Claude (Sonnet 5.5) | Code Structure | Structure the code and debug errors.         |
| Copilot             | Code Structure | Code completion while writing the functions. |
| Claude (Opus 5.5)   | Documentation  | Grammar check.                               |
