# RAMageddon-Safe Analytics – Frontend

Minimal React + Vite UI (black & white only) for the full OpenAPI spec
(`openapi.yaml`): status, records, search/count, configuration, cost, metrics.

## How it talks to the backend

The browser only ever calls `/api/*` on its own origin. A reverse proxy forwards
those calls to the Google API Gateway and adds the `X-API-Key` header, so the key
never reaches the browser:

- **dev:** Vite proxy (`vite.config.js`), values from `.env.local`
- **prod:** nginx in the container (`nginx.conf.template`), `API_KEY` comes from
  Google Secret Manager

## Local development

```bash
cp .env.example .env.local   # set GATEWAY_URL (incl. any base path) and API_KEY
npm install
npm run dev
```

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
