# P06 metrics service

This read-only Jolie service implements [`GET /metrics`](../openapi.yaml).
Firestore returns `MetricEvent` documents from the `metrics` collection in
ascending order of their native `timestamp` field. Jolie uses that order to
build the groups and sorts durations within each group to compute percentiles.
`GET /metrics` requires `X-API-Key` to match the service's nonempty `API_KEY`.

## Run with Docker

Run these commands from the repository root in PowerShell. The image uses the
`scad-p06-db` Firestore database in project `scad-p06`. Use a Google Cloud
identity with read access to that database.

```powershell
docker build -t scad-p06-metrics P06/metrics

$env:API_KEY = 'secret'
$env:FIRESTORE_ACCESS_TOKEN = gcloud auth print-access-token

docker run --rm -p 127.0.0.1:8081:8081 `
  -e API_KEY -e FIRESTORE_ACCESS_TOKEN scad-p06-metrics
```

Edit the query variables at the top of [`test-client.mjs`](test-client.mjs).
The comments list the allowed values. Set a variable to `undefined` to omit
that parameter. From a second terminal, run the client with Node.js 22. It
uses `X-API-Key: secret`, prints the aggregate JSON, and exits with an error
if the request fails.

```powershell
node P06/metrics/test-client.mjs
```

Set `METRICS_URL` to use a different service address.

When the local access token expires, stop the container, refresh the token,
and run the container again.

## Run locally

Use Jolie 1.13.4, Java 21 or later, and Google Cloud credentials with Firestore access. Run these commands from the repository root in PowerShell:

```powershell
Set-Location P06/metrics
$env:API_KEY = 'local-demo-key'
$env:FIRESTORE_PROJECT_ID = 'your-project-id'
$env:FIRESTORE_DATABASE_ID = 'your-database-id'
$env:FIRESTORE_ACCESS_TOKEN = gcloud auth print-access-token
jolie --responseTimeout 10000 main.ol
```

The default address is `socket://0.0.0.0:8081`. To change it, override the
Jolie `ADDRESS` constant, e.g. `jolie -C 'ADDRESS="socket://127.0.0.1:9090"' main.ol`.
Use a private address and a separate secret outside local development.

Point the event writer at the same Firestore database. Query the aggregate
from another terminal.

```powershell
$headers = @{ 'X-API-Key' = 'local-demo-key' }
Invoke-RestMethod 'http://127.0.0.1:8081/metrics?groupBy=operation' -Headers $headers | ConvertTo-Json -Depth 6
```

## Google Cloud configuration

The default project is `scad-p06` and the default database is `scad-p06-db`.
Set `FIRESTORE_PROJECT_ID` and `FIRESTORE_DATABASE_ID` to match the event writer.
On Cloud Run, leave `FIRESTORE_ACCESS_TOKEN` unset. Jolie obtains an access
token from the metadata server using the service's identity. Grant that
identity Firestore read access.
For a local connection to Cloud Firestore, set `FIRESTORE_ACCESS_TOKEN` to a
short-lived Google OAuth access token with Firestore access.

## Aggregation

- Filter by `operation`, `mode`, or both. Firestore applies the time window,
  including `from` and excluding `to`. Use RFC 3339 timestamps and URL-encode
  positive offsets as `%2B`.
- `groupBy` accepts `operation`, `mode`, `algorithm` or `none` (default). Algorithm
  means the conventional algorithm, the searchable technique, or `none` for raw data.
  Ungrouped results have `key: {}`. No matching events returns `{"groups":[]}`.
- Durations use the arithmetic mean, nearest-rank p50 and p95, and maximum.
  `rawBytesProcessed` and `storedBytes` sum each event's reported sizes, so repeated
  searches count the same data again. Use `GET /status` for the current storage size.
  Decompressions are counted and peak temporary memory is the largest reported value.
- A group appears in the order of its earliest matching event. Each request reads
  its time window from Firestore. A database failure returns `502`.

## Check

Use a dedicated, empty Firestore database for each run. The tests assume no existing events and write test documents to the `metrics` collection. They attempt to delete their documents after the run, but interrupted runs can leave data behind. In a second terminal, set the same `API_KEY`, `FIRESTORE_ACCESS_TOKEN`, `FIRESTORE_PROJECT_ID` and `FIRESTORE_DATABASE_ID` values used to start Jolie. The Google identity needs permission to read, create and delete documents.

```powershell
Set-Location P06/metrics
jolie --check main.ol
node --test metrics.test.mjs
```

Set `METRICS_URL` to override the default test URL of `http://127.0.0.1:8081`.
