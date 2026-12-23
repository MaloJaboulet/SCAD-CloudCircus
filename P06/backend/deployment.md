# Deployment

| Cloud Run service   | Runtime                     | Built from                | Role                                                |
|---------------------|-----------------------------|---------------------------|-----------------------------------------------------|
| `scad-p06-frontend` | nginx + React               | `frontend/Dockerfile`     | Public UI, adds the API key server-side             |
| `backend-wasm`      | Spin (WebAssembly)          | `backend/Dockerfile.wasm` | Answers while Docker starts, then forwards to it    |
| `backend-docker`    | Node.js                     | `backend/Dockerfile.node` | Main backend, keeps the records in RAM              |
| `metrics`           | Jolie                       | `metrics/Dockerfile`      | `GET /metrics`, reads the events from Firestore     |


**WASM to Docker switch** (`src/proxy.ts`): while Docker is not ready, `backend-wasm` checks its `/health` at most every 2 s,
which also wakes it up, and answers requests itself. Once Docker is up, requests are forwarded. If Docker fails
(network error, timeout, 502/503/504), WASM answers again. The `X-Served-By` header shows who answered.

**Limits:** `backend-wasm` starts with empty storage on every request, so records or a configuration sent before the switch
are lost. `backend-docker` loses its records when the instance stops. gzip and zstd only work in Docker.

All commands run from the repository root in PowerShell.

## Run locally

```powershell
docker build -f P06\backend\Dockerfile.node -t backend-docker:local P06
docker build -f P06\backend\Dockerfile.wasm -t backend-wasm:local P06

# Optional, for metrics: short-lived Firestore token for the WASM container
$env:SPIN_VARIABLE_FIRESTORE_ACCESS_TOKEN = gcloud auth application-default print-access-token

docker run -d --name backend-docker -p 8081:8080 backend-docker:local
docker run -d --name backend-wasm -p 8080:8080 `
  -e SPIN_VARIABLE_FIRESTORE_ACCESS_TOKEN `
  -e SPIN_VARIABLE_DOCKER_BACKEND_URL=http://host.docker.internal:8081 `
  backend-wasm:local

curl.exe -i http://127.0.0.1:8080/status
```

Without Google credentials, metric writes fail and are only logged. For development without Docker, run `npm run dev` in `P06/backend`.

Frontend (sends `/api/*` to port 8080):

```powershell
Set-Location P06\frontend
npm install
npm run dev
```

## Deploy

Project `scad-p06`, Cloud Run in `europe-west6`, API Gateway in `europe-west1` (not available in Zurich).

```powershell
gcloud auth configure-docker europe-west6-docker.pkg.dev   # once
.\deploy-p06-backend.ps1
.\deploy-p06-metrics.ps1
.\deploy-p06-frontend.ps1
```

The backend script does not stop when a Docker build or push fails, so check its output.

After a change to `openapi.yaml`, also update the gateway:

```powershell
.\deploy-p06-gateway.ps1
```

## First-time setup

Needed once per project, in addition to the Artifact Registry repository `scad`, the Firestore database `scad-p06-db`
and the API and gateway `scad-p06-gateway`:

1. Store the gateway's API key as a secret. The file must contain only the key, without a newline at the end:

   ```powershell
   gcloud secrets create scad-p06-key --project scad-p06 --replication-policy automatic --data-file C:\path\to\api-key.txt
   ```

2. Create the service accounts and grant these roles:

   | Service account          | Used by          | Roles                                                                 |
   |--------------------------|------------------|-----------------------------------------------------------------------|
   | `backend-docker-runtime` | `backend-docker` | `datastore.user`                                                      |
   | `backend-wasm-runtime`   | `backend-wasm`   | `datastore.user`, `run.invoker` on `backend-docker`                   |
   | `metrics`                | `metrics`        | `datastore.viewer`, `secretmanager.secretAccessor` on `scad-p06-key`  |
   | `frontend-runtime`       | frontend         | `secretmanager.secretAccessor` on `scad-p06-key`                      |
   | `api-gateway-backend`    | API Gateway      | `run.invoker` on `backend-wasm` and `metrics` (metrics: set by script) |

   Replace the `<...>` placeholders with the values from the table:

   ```powershell
   # Create an account (once for each of the five)
   gcloud iam service-accounts create "<account>" --project scad-p06

   # datastore.user / datastore.viewer
   gcloud projects add-iam-policy-binding scad-p06 --condition=None `
     --member "serviceAccount:<account>@scad-p06.iam.gserviceaccount.com" --role "roles/<role>"

   # secretmanager.secretAccessor
   gcloud secrets add-iam-policy-binding scad-p06-key --project scad-p06 `
     --member "serviceAccount:<account>@scad-p06.iam.gserviceaccount.com" --role roles/secretmanager.secretAccessor
   ```

3. After the first backend deployment, grant `run.invoker` on `backend-docker` and `backend-wasm` (the services must exist first):

   ```powershell
   gcloud run services add-iam-policy-binding "<service>" --region europe-west6 --project scad-p06 `
     --member "serviceAccount:<account>@scad-p06.iam.gserviceaccount.com" --role roles/run.invoker
   ```

4. Put the Cloud Run URLs of `backend-wasm` and `metrics` into `openapi.yaml` and run `.\deploy-p06-gateway.ps1`.

## Check

`GET /health` works through the gateway without a key, all other routes need `X-API-Key`.
Calling `backend-wasm`, `backend-docker` or `metrics` directly must return `403`.
