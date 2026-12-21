# Backend (search, compression, decompression)

One TypeScript codebase, two flavours (T4): **container** (Node, Cloud Run) and **wasm** (Spin).

## Rules

- `src/core` must not use Node APIs. `npm run typecheck` fails if it does.
- New codec = new file in `core/codecs/` + one entry in `core/codecs/index.ts`. Nothing else.
- `../openapi.yaml` is the source of truth. API change = spec first, then `npm run gen:api`, then `app.ts` / `core/service.ts`.
  `npm run typecheck` shows where the code no longer matches the spec.
- Changes to `core/types.ts` affect everyone: announce them in the team first.
- Add dependencies only with `npm install --save-exact` and commit `package-lock.json`.
- Run `npm run typecheck` and Prettier (repo root config) before pushing.

## Run

```sh
npm install
npm run dev            # container flavour on :8080
npm run spin           # wasm flavour (needs Spin CLI)
docker build -t backend .
```

Environment (container): `PORT`, `API_KEY` (if set, required as `X-API-Key`), `METRICS_URL`, `WASM_URL` (enables the flavour switch).

## API

See [`../openapi.yaml`](../openapi.yaml). Errors use `application/problem+json`.
The Node backend sends events to the [Jolie metrics service](../metrics/README.md)
and forwards `GET /metrics` when `METRICS_URL` is set. Configure the same nonempty
`API_KEY` on both services. Without `METRICS_URL`, events are dropped and the route
returns `501`. The Spin entry point still runs without metrics.
