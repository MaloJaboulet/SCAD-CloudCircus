## How the scraper works

The scraper runs once a day as an OpenShift **CronJob**: it fetches the GPU spot prices (Azure, Google Cloud), writes
them to the SQLite database `/data/pricing.db` and exits.
`/data` is a volume shared with the backend, which reads the database.

| Variable      | Value                                            |
|---------------|--------------------------------------------------|
| `GCP_API_KEY` | API key for the Google Cloud Billing Catalog API |

For local testing, put it in `P05/scraper/.env` (in `.gitignore`, never commit it) and run
`node --env-file=.env src/scraper.js`.

## Updating the image (after changes)

From the repository root, with Docker Desktop running:

```bash
cd P05/scraper
docker build -t scad-p05-scraper .
docker tag scad-p05-scraper martiel3/scad-p05-scraper:latest
docker login
docker push martiel3/scad-p05-scraper:latest
```

Image: https://hub.docker.com/r/martiel3/scad-p05-scraper (the repository must be **public**).

The CronJob uses `imagePullPolicy: Always`, so the next run automatically uses the new image. No restart needed.

## Setting up on APPUiO (once)

Open the OpenShift web console (https://portal.appuio.cloud/zones → **OpenShift Web Console**), select the project and
use **+Add** → **Import YAML** for each of the following. YAML must be indented with **spaces**, not tabs.

**1. Secret** (fill in the key, never commit the filled-in YAML):

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: scraper-secrets
type: Opaque
stringData:
  GCP_API_KEY: "<api key>"
```

**2. Volume** (skip if the backend already created `pricing-data`):

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: pricing-data
spec:
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: 1Gi
```

**3. CronJob** (daily at 06:00 UTC):

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: scad-p05-scraper
spec:
  schedule: "0 6 * * *"
  concurrencyPolicy: Forbid
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: OnFailure
          containers:
            - name: scraper
              image: docker.io/martiel3/scad-p05-scraper:latest
              imagePullPolicy: Always
              envFrom:
                - secretRef:
                    name: scraper-secrets
              volumeMounts:
                - name: data
                  mountPath: /data
          volumes:
            - name: data
              persistentVolumeClaim:
                claimName: pricing-data
```

SQLite needs scraper and backend on the **same node** when they share the volume (ReadWriteOnce). If the job stays in
`Pending` with a volume error, the backend pod is on another node.

## Running it manually

Instead of waiting for the schedule (requires `oc login`, command via **Copy login command** in the web console):

```bash
oc create job --from=cronjob/scad-p05-scraper scraper-test-1
oc logs -f job/scraper-test-1
```

Expected log: `azure: … scraped, … new` and `gcp: … scraped, … new`.
