# Backend (search, compression, decompression)

One TypeScript codebase, two flavours (T4): **container** (Node, Cloud Run) and **wasm** (Spin).

```
src/
├── core/                 # pure logic, runs in Node AND Wasm (no process, Buffer, node:*)
│   ├── types.ts          # shared types = contract (keep in sync with OpenAPI)
│   ├── codecs/
│   │   ├── codec.ts      # Codec interface
│   │   ├── index.ts      # registry of all configurations
│   │   ├── none.ts       # reference implementation
│   │   ├── gzip.ts       # TODO
│   │   └── fm-index.ts   # TODO (searchable without decompression)
│   ├── search.ts         # plain-text search, shared by codecs that decompress
│   ├── service.ts        # dataset store (RAM) + measurements
│   ├── cost.ts           # cost model (TODO: real prices)
│   └── metrics.ts        # sends events to the metrics service
├── app.ts                # HTTP routes (Hono), shared by both flavours
├── flavour-switch.ts     # T4 switching logic (TODO)
├── main.node.ts          # entry point container
└── main.spin.ts          # entry point wasm
```

## Rules

- `src/core` must not use Node APIs. `npm run typecheck` fails if it does.
- New codec = new file in `core/codecs/` + one line in `core/codecs/index.ts`. Nothing else.
- New endpoint = route in `app.ts` + logic in `core/service.ts` + OpenAPI spec.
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

Environment (container): `PORT`, `METRICS_URL`, `WASM_URL` (enables the flavour switch).

## API

| Method | Path                    | Body                                            |
| ------ | ----------------------- | ----------------------------------------------- |
| GET    | `/health`               |                                                 |
| GET    | `/configs`              |                                                 |
| POST   | `/datasets`             | `{ "text": "...", "codecId": "gzip-9" }`        |
| GET    | `/datasets/:id`         | (includes cost estimate)                        |
| DELETE | `/datasets/:id`         |                                                 |
| POST   | `/datasets/:id/search`  | `{ "pattern": "ana", "mode": "substring" }`     |

Codecs that are not implemented yet return `501`.
