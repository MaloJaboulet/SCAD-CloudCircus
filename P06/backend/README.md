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

The Node entry point reads `PORT` and the Firestore settings below. See [deployment.md](deployment.md)
for the Spin proxy and Cloud Run configuration.

## Metrics storage

Await `MetricsStore.write(event)` to persist a `MetricEvent`. Shared route handlers typed with
`BackendEnv` can get the configured store with `c.get('metricsStore')`. The value is available in
the Node backend when `FIRESTORE_PROJECT_ID` is set. Each event is stored in its own Firestore
document. The write rejects on failure so the caller can decide how to handle it.

For local development with a running Firestore emulator, set `FIRESTORE_PROJECT_ID` to the
emulator's project ID and `FIRESTORE_EMULATOR_HOST` to its host and port, such as `127.0.0.1:8080`.
Set `PORT=8081` for the backend if the emulator uses port 8080.

## API

See [`../openapi.yaml`](../openapi.yaml). Everything not implemented yet returns `501`
(gzip, fm-index, `GET /metrics`). Errors use `application/problem+json`.
