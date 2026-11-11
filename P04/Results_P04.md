# P04 - RouteSafe

RouteSafe checks the weather risk of a hiking route. The user uploads a GPX file, sets a start time and a hiking pace. The app then shows a risk score (1-5), a map and a short summary.

## Technical Setup

### Providers
- **Cloudflare Workers**: all functions and the workflow
- **Cloudflare Workflows**: runs the steps of the app
- **Cloudflare R2**: stores the uploaded GPX file
- **Google Cloud Run** (europe-west1): receiver container (short-running)
- **APPUiO / OpenShift** (Exoscale, Geneva): frontend container (long-running)
- **Open-Meteo**: external weather API

### Languages
- TypeScript: parser, subsetter, workflow engine
- JavaScript (Node.js): weather, risk analyzer, receiver, frontend

### Microservices
| Service | Type | Provider | Task |
| --- | --- | --- | --- |
| frontend | container (long-running) | APPUiO | web page, uploads GPX to R2, starts workflow |
| receiver | container (short-running) | Google Cloud Run | checks if the file is too big (R1) |
| workflow-engine | function | Cloudflare | calls all steps in order |
| gpx-parser | function | Cloudflare | reads GPX from R2, calculates time per point |
| gpx-subsetter | function | Cloudflare | reduces the points (default 50) |
| weather | function | Cloudflare | gets weather for every point from Open-Meteo |
| risk-analyzer | function | Cloudflare | calculates the risk score |

### Architecture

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
    FE --> R2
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

The frontend container is in front of the functions. The browser only talks to the frontend server, so the bucket keys stay on the server.

### Workflow

```mermaid
flowchart TD
    Start(["Frontend: POST /start<br/>key, startTime, paceKmh, limitAwareness"]) --> Recv

    Recv["Step 1: File Receiver"] --> R1{"R1 on?"}
    R1 -- "no" --> Parse["Step 2: Parser<br/>read GPX from R2, add time per point"]
    R1 -- "yes" --> Check{"size too large/<br/>parse time too long?"}
    Check -- "no" --> Parse
    Check -- "yes" --> Stop["return 'File is too big<br/>and exceeds the limit.'"]

    Parse --> Sub["Step 3: Subsetter<br/>reduce to max. 50 points"]
    Sub --> Weather["Step 4: Weather<br/>forecast from Open-Meteo"]
    Weather --> Analyze["Step 5: Risk Analyzer<br/>risk 1-5 + summary"]
    Analyze --> Done["return result"]

    Recv & Parse & Sub & Weather & Analyze -. "error" .-> Retry{"retry<br/>(max. 3x, 5 s linear,<br/>timeout 2 min)"}
    Retry -. "still failing" .-> Err["workflow errored"]

    Stop --> Clean
    Done --> Clean
    Err --> Clean
    Clean["Step 6: delete file from R2"] --> End(["Frontend polls GET /status<br/>and shows result or error"])
```

## Selected Requirements

- **R1 Limit awareness**: The receiver checks the file size in R2 (no download). It estimates the parse time with `1 ms + 4 ms per MB`. If this is more than the 10 ms CPU limit of Cloudflare Workers Free (or the file is bigger than 100 MB), it returns `false` and the workflow stops with a clear message. In the frontend you can switch R1 on/off with a checkbox.
- **Managed workflow engine**: We use Cloudflare Workflows instead of a second R. Each step has 3 retries (5 s, linear) and a 2 min timeout.

## Complexity

The app is not very big, but it has many parts. It is:
- **multi-cloud**: Cloudflare, Google Cloud and APPUiO
- **cross-region**: Belgium (Cloud Run), Switzerland (APPUiO), Cloudflare edge
- **mixed-tech**: FaaS, serverless CaaS, long-running container, object storage, workflow
- **cloud-native**: stateless services, all communication over HTTP

The hard part was not the code, but the configuration: secrets, keys for R2 and the URLs between all services.

## Reliability

What works well:
- Big files are stopped early (R1) instead of crashing the parser.
- The workflow retries failed steps automatically.
- The uploaded file is always deleted at the end, also when a step fails.
- Inputs are checked in every function (e.g. coordinates must be in Switzerland).

Remaining risks:
- The parse time estimate is a guess, not a real measurement.
- No failover (R3): if Cloudflare, Cloud Run or Open-Meteo is down, the app fails.
- No health check or auto-restart (R4) for the containers.
- Many providers means many points that can fail.

Was it worth it? For a small app the effort is high. But R1 and the retries are cheap and helpful. Using three providers mostly adds risk, not reliability.

## Why a Workflow

We used Cloudflare Workflows because the app is a fixed chain of steps. The workflow gives us retries, timeouts, a status we can poll from the frontend, and a clean `finally` step to delete the file. Without it, we would need to write all of this ourselves.

## Links

- Frontend: https://scad-p04-routesafe-frontend-scad-p04-team8.apps.exoscale-ch-gva-2-0.appuio.cloud/
- Receiver: https://scad-p04-routesafe-receiver-13072228040.europe-west1.run.app/
- Workflow: https://workflow-engine.jaboumal.workers.dev/
- Docker Hub: https://hub.docker.com/u/martiel3
- Screencast: TODO

## AI Declaration

| AI tool             | Purpose        | Application Area                                          |
|---------------------|----------------|-----------------------------------------------------------|
| Claude (Sonnet 5.5) | Code Structure | Structure the code and debug errors.                      |
| Copilot             | Code Structure | Code completion while writing the functions.              |
| Claude (Opus 5.5)   | Documentation  | Write a first version of this file based on the repo.     |
