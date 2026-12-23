# P06 - RAMageddon-Safe Analytics App

## Deliverables (TODO: Delete this section when done)

As a final project, there is a comprehensive set of deliverables.

- As usual, a brief description on what was built (team, functionality, architecture,
  chosen development techniques).
- High quality code and artefacts, after linting/quality checking. For 4-person
  groups a report on container quality is mandatory, for others it is optional.
- Experiment data: which configuration leads to which cost. Note: This does not
  require actual deployment on large VMs/container runtimes, but the numbers
  should be based on real pricing and some assumptions (e.g. data storage is for
  one month in Zurich region and 5 searches per day).
- Via shared login-less link referenced from Git: Pitch video 1-2 minutes
  highlighting the necessity for SMEs to build their applications that way to survive
  the RAMageddon.

## What we built

**Team (Group 8):** Elias Marti (martiel3), Malo Jaboulet (jaboumal), Leo Widmer (widmele2)

A text analytics app that keeps its data in RAM and shows if/how compression lowers the memory bill.
Users upload text records, search or count them, switch the compression and compare the cost.

| Mode         | Storage      | Search                                            |
|--------------|--------------|---------------------------------------------------|
| None         | raw text     | substring and regex                               |
| Conventional | gzip or zstd | substring and regex, decompresses for each search |
| Searchable   | FM-index     | substring only, directly on the compressed data   |

## Architecture

- **Frontend:** React, served by nginx, which adds the API key so that it never reaches the browser.
- **Backend:** one TypeScript codebase (Hono) built as two containers. The WebAssembly one (Spin) answers while the
  Node.js one starts, then forwards requests to it. gzip and zstd are only available in the Node.js one.
- **Metrics:** the backend writes one event per upload, search, count or configuration change to Firestore.
  A Jolie service aggregates them.
- All four containers run on Google Cloud Run. Only the frontend and the API Gateway are public.

How to run and deploy: [deployment.md](backend/deployment.md)

## Development techniques

- **API first:** [openapi.yaml](openapi.yaml) is the source of truth. The backend types and the frontend client are
  generated from it, and it configures the API Gateway.
- **Quality:** strict type checking in the backend, automated tests for backend and metrics.

## Cost model

- Cost = RAM (stored data + memory reserved for decompression) + CPU time of the searches (average measured search time,
  counted as one vCPU).
- Assumptions: Zurich region (`europe-west6`), 30 days of storage, 5 searches per day.
- Prices: [Cloud Run list prices](https://cloud.google.com/run/pricing), about CHF 5.01 per GB RAM and month and
  CHF 0.067 per vCPU hour (at 0.865 CHF/USD), without free tier or discounts.

## AI Declaration

We planned the tech stack and the architecture ourselves. The implementation was done with AI tools.

| AI tool                    | Purpose        | Application Area                                                               |
|----------------------------|----------------|--------------------------------------------------------------------------------|
| Claude Code, ChatGPT Codex | Implementation | Code of all components, based on our plan.                                     |
| Claude Code                | FM-index       | Fully AI-generated, as we did not find a usable library for the implementation |
| Claude Code                | Documentation  | Deployment documentation.                                                      |
