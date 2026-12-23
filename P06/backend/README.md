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

Route handlers typed with `BackendEnv` can call `await c.var.writeMetrics(event)` to persist a
`MetricEvent` from `src/core/types.ts`. The wrapper returns `true` after a successful write,
returns `false` when the app has no metrics store, and rejects on write failure.

Both backends default to project `scad-p06` and database `scad-p06-db`. For Node, set
`FIRESTORE_PROJECT_ID` or `FIRESTORE_DATABASE_ID` to override the respective default. Each event
is stored in its own Firestore document.

For Spin, use `SPIN_VARIABLE_FIRESTORE_PROJECT_ID` and `SPIN_VARIABLE_FIRESTORE_DATABASE_ID`
to override the defaults. On Cloud Run, Spin obtains an access token from the metadata service;
its service account needs the Firestore Database User role (`roles/datastore.user`) to read and write metrics.
The Node runtime service account needs the same role. For a local Docker run, set
`SPIN_VARIABLE_FIRESTORE_ACCESS_TOKEN` to a short-lived Google application default access token
(for example, from `gcloud auth application-default print-access-token`). Refresh the token and
recreate the container when it expires.

For local development with a running Firestore emulator, set `FIRESTORE_PROJECT_ID` to the
emulator's project ID and `FIRESTORE_EMULATOR_HOST` to its host and port, such as `127.0.0.1:8080`.
Set `PORT=8081` for the backend if the emulator uses port 8080.

With Firestore configured, each successful `POST /records`, `PUT /configuration`, `POST /search` and
`POST /count` request writes one event to the `metrics` collection. Run the test client from `backend/`, passing the backend base URL if it uses a
different port:

```sh
node test-firestore.mjs http://localhost:8081
```

The client checks the `X-Sample-Metric-Written` response header, which is set after Firestore accepts
the write. If the write fails, the error is logged and the request is still answered.
Set the `API_KEY` environment variable when calling through API Gateway.

## Storage and search

Each upload is stored in RAM as one block. All block types have the same methods, so `StorageService`
does not need to know which mode is active:

- `PlainBlock` (`src/search/blocks.ts`): no compression, searches the text directly.
- `CompressedBlock` (`src/search/blocks.ts`): gzip/zstd, decompresses for each search. Docker only.
- `FmIndex` (`src/search/fm-index.ts`): searches directly on the compressed data, no regex.

## API

See [`../openapi.yaml`](../openapi.yaml). Errors use `application/problem+json`.
The [Jolie metrics service](../metrics/README.md) reads and aggregates events from Firestore.

`GET /cost` estimates the current dataset's RAM and search costs in CHF. The defaults
are 30 days of storage and five searches per day. `storageDurationDays` and
`searchesPerDay` override these values for one report.

`GET /cost/assumptions` returns the current rates and usage assumptions.
`PUT /cost/assumptions` replaces them for subsequent reports. Docker stores the
assumptions in the app instance and Spin stores them in its key-value store.

`POST /cost/estimate` compares configurations at the current or hypothetical
raw byte count. Request-specific assumptions apply only to that estimate.
Each item's `estimationSource` identifies how it was priced.

- `measured` uses up to 32 Firestore search events matching the runtime, mode,
  algorithm and level or technique, and raw byte count. The backend queries
  Firestore directly. Equal sizes do not imply identical data or queries.
- `extrapolated` uses the closest size in up to 32 matching search events
  returned without the byte filter. At the selected size the backend averages
  stored bytes and duration and takes the largest temporary memory measurement.
- `benchmark` and `sample-benchmark` apply if history is missing or the lookup
  fails or exceeds two seconds. The backend searches for `the` and `error`
  (case-sensitive, up to 100 matches each) on all current records up to
  20,000,000 raw bytes, or a sample up to that size for larger datasets.
  A selected conventional block must still be decompressed in full.
  Benchmark results stay in memory per configuration until ingestion, deletion,
  reconfiguration or process restart. Synthetic searches never enter Firestore.
- `unavailable` indicates insufficient data or a zero target. Storage assumes
  no compression savings and one extra raw copy for conventional decompression.
  Compute cost is a zero placeholder. These rows cannot win `cheapestIndex`.

Storage, temporary memory and scan durations scale linearly to the target
size. FM-index search duration retains the observed value.

The estimate prices stored data plus reserved temporary memory for the full storage
period. It uses decimal GB and a 30-day month. Search elapsed time is treated as
time on one vCPU. `GET /cost` averages searches since the last dataset or
configuration change. Until a search is measured, that report omits the average and
reports zero compute cost. The estimate covers dataset RAM and search time at
list rates before free-tier credits and discounts.
