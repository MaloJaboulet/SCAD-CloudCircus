Link to the website: https://scad-p04-routesafe-frontend-scad-p04-team8.apps.exoscale-ch-gva-2-0.appuio.cloud/

## How the frontend works

The frontend container runs a small Node server ([server.js](server.js)) instead of plain nginx. It:

- serves the page from `public/` (`index.html`, `style.css`, `js/*.js`)
- `POST /api/analyze?startTime=...&paceKmh=...&limitAwareness=...` (body = the GPX file): checks the size (max 50 MB), uploads the file to the bucket and starts the workflow
- `GET /api/status?id=...`: forwards the status request to the workflow

The bucket access key/secret are only stored on the server (environment variables), never in the browser.
Because the browser only talks to its own server, the workflow worker does **not** need CORS headers.

The id of the last analysis is stored in the browser (`localStorage`), so after a reload (F5) the last result is loaded again.

### Environment variables

| Variable | Value                                                      |
|---|------------------------------------------------------------|
| `BUCKET_ENDPOINT` | URL of the endpoint                                        |
| `BUCKET_NAME` | name of the bucket                                         |
| `BUCKET_ACCESS_KEY_ID` | "Access Key" for S3 clients (from the bucket owner)        |
| `BUCKET_SECRET_ACCESS_KEY` | "Secret Access Key" for S3 clients (from the bucket owner) |

The bucket API token is **not** needed by the frontend (it uses the S3 access key + secret).
For local testing, create a `.env` file in `P04/frontend` with these variables. `.env` is in `.gitignore` and must never be committed.

## Calling the workflow

The frontend server calls the workflow in two steps.

### 1. Start: `POST https://workflow-engine.jaboumal.workers.dev/start`

Header `Content-Type: application/json`, body:

```json
{
  "key": "3f0c2b1e-8c1a-4d55-9a57-0d7f3b1c9e42.gpx",
  "startTime": "2026-11-11T08:00",
  "paceKmh": 5,
  "limitAwareness": true
}
```

| Field | Type | Meaning |
|---|---|---|
| `key` | string | object key of the uploaded GPX file in the bucket (random UUID + `.gpx`) |
| `startTime` | string | start time entered by the user, local time, format `YYYY-MM-DDTHH:mm` (same format as the weather function's `time`) |
| `paceKmh` | number | hiking pace in km/h (> 0) |
| `limitAwareness` | boolean | checkbox "R1 Limit awareness": `true` = R1 handling on, `false` = off (for the demo) |

Response: `{ "id": "<workflow instance id>" }`

### 2. Status: `GET https://workflow-engine.jaboumal.workers.dev/status?id=<id>`

The frontend polls this every 2 seconds until `status` is `complete`, `errored` or `terminated`.
Response (Cloudflare Workflows instance status):

```json
{ "status": "complete", "error": null, "output": { "..." } }
```

If `status` is `errored`/`terminated`, the frontend shows `error` (e.g. "Parser failed: 400" for an invalid GPX file).

### Expected `output` (what the frontend displays)

```json
{
  "message": "Workflow completed successfully.",
  "result": { "...": "risk analyzer response, see P04/backend/scad-p04-risk-analyzer/risk-analyzer_usage.md" }
}
```

If the workflow stops early (e.g. R1: `{ "message": "File is too big and exceeds the limit." }`, no `result`), the frontend shows `message` as an error.

From `result` the frontend shows:

- **Result:** overall risk (1–5), `summary.text`, `summary.main_concerns`, start/arrival/duration (from the first/last `time`), checked points, points with risk, temperature range, max. rain probability, max. gusts
- **Map:** the route through `results[].lat/lon`, every point coloured by its `risk`
- **Risk along the route:** risk per point over time (and the elevation, if the points contain `ele`)
- **Warnings:** consecutive points with the same risk and `reasons` merged into one time range, with weather details
- **Raw workflow output:** the complete `output` as JSON (collapsed)

## Frontend files

| File | Content |
|---|---|
| `server.js` | Node server: static files, upload to the bucket, workflow calls |
| `public/index.html`, `public/style.css` | page and styles |
| `public/js/main.js` | form, start time limits (now … 15 days ahead), polling, restore after F5 |
| `public/js/api.js` | calls to `/api/analyze` and `/api/status` |
| `public/js/map.js` | swisstopo map |
| `public/js/views.js` | result, timeline and warnings |
| `public/js/dom.js` | small helpers (DOM, time formatting, risk colours) |

## Updating the Frontend (after changes)

Whenever something in the frontend (`P04/frontend`) changes, the Docker image has to be rebuilt and pushed to Docker Hub.

1. **Start Docker Desktop** and switch to the frontend folder (from the repository root):
   ```bash
   cd P04/frontend
   ```

2. **Rebuild the image:**
   ```bash
   docker build -t routesafe-frontend .
   ```

3. **Optional: test locally**, then open http://localhost:8080 (stop with `Ctrl + C`):
   ```bash
   docker run --rm -p 8080:8080 --env-file .env routesafe-frontend
   ```

4. **Tag the image for Docker Hub:**
   ```bash
   docker tag routesafe-frontend martiel3/scad-p04-routesafe-frontend:latest
   ```

5. **Log in to Docker Hub** (only needed if you are not logged in yet):
   ```bash
   docker login
   ```

6. **Push the image:**
   ```bash
   docker push martiel3/scad-p04-routesafe-frontend:latest
   ```

The current image is then available at https://hub.docker.com/r/martiel3/scad-p04-routesafe-frontend

### Setting the environment variables on APPUiO (once)

The bucket values are stored as a secret in the OpenShift web console and passed to the container as environment variables:

1. Open the OpenShift web console (see steps 1–3 below) in the **Developer** perspective, project `scad-p04-team8`.
2. Go to **Secrets** → **Create** → **From YAML**, replace the content with the following, fill in the values (keep the quotes) and click **Create**:
   ```yaml
   apiVersion: v1
   kind: Secret
   metadata:
     name: routesafe-bucket
   type: Opaque
   stringData:
     BUCKET_ENDPOINT: "https://eb037e13f6220751c377f901494cd028.r2.cloudflarestorage.com"
     BUCKET_NAME: "<bucket name>"
     BUCKET_ACCESS_KEY_ID: "<access key>"
     BUCKET_SECRET_ACCESS_KEY: "<secret access key>"
   ```
   `stringData` takes the values as plain text, OpenShift encodes them itself. Never commit the filled-in YAML.
3. On the new secret, click **Add Secret to workload**, choose `scad-p04-routesafe-frontend`, select **Environment variables** and click **Save**. The pod restarts automatically.
4. Check: the deployment YAML now contains `envFrom:` with `secretRef: name: routesafe-bucket` (instead of `env: []`).

### Updating the deployment on APPUiO

APPUiO does not detect new images on Docker Hub automatically. After pushing a new image, the deployment has to be restarted so that it pulls the latest version.

1. Open the APPUiO web console for your zone (see https://portal.appuio.cloud/zones) and log in.
2. Click by the Exoscale on the **OpenShift Web Console** button to open the OpenShift web console.
3. Switch to the **Developer** perspective and select our project `scad-p04-team8` (top dropdown **Project**).
4. Go to **Topology** and click on the `scad-p04-routesafe-frontend` deployment.
5. In the top right, click **Actions** → **Restart rollout**.
6. Wait until the new pod is running (dark blue ring), then reload the website with `Ctrl + F5` to bypass the browser cache.

The deployment must pull the image directly from Docker Hub, otherwise **Restart rollout** keeps using the old image
(set once under **Actions** → **Edit Deployment** → **Images**):

- "Deploy image from an image stream tag" is **unchecked**
- Image name: `docker.io/martiel3/scad-p04-routesafe-frontend:latest`
- In the deployment YAML: `imagePullPolicy: Always`
- In the deployment YAML, the annotation `alpha.image.policy.openshift.io/resolve-names: '*'` is **removed** (otherwise OpenShift rewrites the image back to the old image stream)
