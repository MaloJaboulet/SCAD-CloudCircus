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

```bash
PROJECT=your-project
REGION=europe-west6          # Zurich
GATEWAY_URL=https://YOUR-GATEWAY-ID.REGION.gateway.dev

# 1) store the key once
printf '%s' 'YOUR_API_KEY' | gcloud secrets create ramageddon-api-key --data-file=- --project $PROJECT

# 2) build and deploy
gcloud run deploy ramageddon-frontend \
  --source . \
  --project $PROJECT --region $REGION \
  --allow-unauthenticated --port 8080 \
  --set-env-vars GATEWAY_URL=$GATEWAY_URL \
  --set-secrets API_KEY=ramageddon-api-key:latest
```

The Cloud Run service account needs `roles/secretmanager.secretAccessor` on the secret.

Note: `--allow-unauthenticated` makes the UI (and thus the API behind it) public.
Put IAP or Cloud Run authentication in front if that is not wanted.
