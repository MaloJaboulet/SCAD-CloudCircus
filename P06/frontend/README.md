# RAMageddon-Safe Analytics – Frontend

Minimal React + Vite UI (black & white only) for the full OpenAPI spec
(`openapi.yaml`): status, records, search/count, configuration, cost, metrics.

## How it talks to the backend

The browser only ever calls `/api/*` on its own origin. A reverse proxy forwards
those calls to the backend and can add the `X-API-Key` header, so the key never
reaches the browser:

- **dev:** Vite proxy (`vite.config.js`) targets the local API at `http://localhost:8080`
  by default; set `BACKEND_URL` in `.env.local` to override it
- **prod:** nginx in the container (`nginx.conf.template`), `API_KEY` comes from
  Google Secret Manager

## Local development

```powershell
# From the repository root, start the local backend.
.\local-p06-backend.ps1

# In a second terminal, start the frontend.
Set-Location P06\frontend
npm install
npm run dev
```

The local backend must be running for API calls to succeed. Its port `8080` is the
Spin API entry point, which forwards to the Node backend on port `8081` when available.
For a different upstream, copy `.env.example` to `.env.local` and set `BACKEND_URL`;
set `API_KEY` only when that upstream requires it.

## Deploy to Google Cloud Run

The deployment uses the same Google Cloud project (`scad-p06`) and Cloud Run region
(`europe-west6`) as the backend. The frontend needs the API Gateway key in Secret
Manager. For the first deployment, create the secret and add a version containing
the exact API key value accepted by the gateway. Use a local file containing the key
without a trailing newline; `$ApiKeyFile` below should be its path. Keep that file
private and remove it after the version has been added.

```powershell
$ProjectId = 'scad-p06'
$FrontendRuntimeSa = "frontend-runtime@$ProjectId.iam.gserviceaccount.com"
$ApiKeyFile = 'C:\path\to\api-key.txt'

# Run once; skip creation if the secret already exists.
gcloud secrets create scad-p06-key `
  --project $ProjectId --replication-policy automatic

gcloud secrets versions add scad-p06-key `
  --project $ProjectId --data-file $ApiKeyFile

# Run once; skip creation if this service account already exists.
gcloud iam service-accounts create frontend-runtime `
  --project $ProjectId --display-name 'P06 frontend runtime'

gcloud secrets add-iam-policy-binding scad-p06-key `
  --project $ProjectId `
  --member "serviceAccount:$FrontendRuntimeSa" `
  --role roles/secretmanager.secretAccessor
```

From the repository root, deploy with:

```powershell
.\deploy-p06-frontend.ps1
```

The script obtains the hostname from the existing API Gateway, builds the frontend
image using `P06` as the Docker context (so the OpenAPI spec is available during
client generation), pushes it to the `scad` Artifact Registry repository, then
deploys `scad-p06-frontend` to Cloud Run. The browser only calls `/api/*` on the
frontend origin; Nginx forwards those requests to the gateway and adds the key
from Secret Manager server-side.

The frontend service is publicly accessible; API operations remain protected by
the API Gateway key. The health endpoint does not require the key, as configured
in `P06/openapi.yaml`.
