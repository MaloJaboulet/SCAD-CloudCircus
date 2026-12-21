# P06 metrics service

This Jolie service implements [`GET /metrics`](../openapi.yaml) and accepts the
backend's [`MetricEvent`](../backend/src/core/types.ts) on the internal
`POST /events` route. Both require the same nonempty `API_KEY` in the
`X-API-Key` header. Only `GET /health` is public.

## Run locally

Use Jolie 1.13.4 and Java 21. Start in the repository root in PowerShell.

```powershell
Set-Location P06/metrics
$env:API_KEY = 'local-demo-key'
jolie main.ol
```

The default address is `socket://0.0.0.0:8081`. To change it, override the
Jolie `ADDRESS` constant, e.g. `jolie -C 'ADDRESS="socket://127.0.0.1:9090"' main.ol`.
Use a private address and a separate secret outside local development.

Start the Node backend in another terminal from the repository root.

```powershell
Set-Location P06/backend
$env:API_KEY = 'local-demo-key'
$env:METRICS_URL = 'http://127.0.0.1:8081'
npm ci
npm run gen:api
npm run dev
```

In a third terminal, ingest a record and query the aggregate through the backend.

```powershell
$headers = @{ 'X-API-Key' = 'local-demo-key' }
Invoke-RestMethod 'http://127.0.0.1:8080/records' -Method Post -Headers $headers -ContentType 'application/json' -Body '{"records":["hello"]}'
Invoke-RestMethod 'http://127.0.0.1:8080/metrics?groupBy=operation' -Headers $headers | ConvertTo-Json -Depth 6
```

## Aggregation

- Filter by `operation`, `mode`, or both. The time window includes `from` and excludes
  `to`. Use RFC 3339 timestamps and URL-encode positive offsets as `%2B`.
- `groupBy` accepts `operation`, `mode`, `algorithm` or `none` (default). Algorithm
  means the conventional algorithm, the searchable technique, or `none` for raw data.
  Ungrouped results have `key: {}`. No matching events returns `{"groups":[]}`.
- Durations use the arithmetic mean, nearest-rank p50 and p95, and maximum.
  `rawBytesProcessed` and `storedBytes` sum each event's reported sizes, so repeated
  searches count the same data again. Use `GET /status` for the current storage size.
  Decompressions are counted and peak temporary memory is the largest reported value.
- The log lives in memory in one Jolie process. It grows with delivered events and
  resets on restart. Node sends events in the background and waits for pending
  deliveries before querying. Failed deliveries are logged and are not retried.

## Check

Use a fresh local service for each test run. The tests add events and expect an
empty log. They use Node's built-in test runner and no extra packages.

```powershell
Set-Location P06/metrics
$env:API_KEY = 'local-demo-key'
jolie --check main.ol
node --test metrics.test.mjs
```

Set `METRICS_URL` to override the default test URL of `http://127.0.0.1:8081`.
Set `BACKEND_URL=http://127.0.0.1:8080` before the test run to include the
integration test with a fresh Node backend. It adds a record and searches for it.
