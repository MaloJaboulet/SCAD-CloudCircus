## Overview

Two containers share the volume `/data` with the SQLite database `pricing.db`:

| Container | What it does                                                                       | Runs                                  |
|-----------|------------------------------------------------------------------------------------|---------------------------------------|
| `scraper` | fetches the GPU spot prices (Azure, Google Cloud) and appends them to the database | once, then exits (meant to run daily) |
| `backend` | `GET /health` and `GET /pricing` (all entries, newest first) on port 3000          | permanently                           |

The scraper needs one environment variable:

| Variable      | Value                                            |
|---------------|--------------------------------------------------|
| `GCP_API_KEY` | API key for the Google Cloud Billing Catalog API |

Put it in `P05/scraper/.env` (in `.gitignore`, never commit it). Without it, only Azure is scraped.

### How to get a GCP API key

The key is not shared. Create your own (free, a few minutes):

1. Open https://console.cloud.google.com and create a project.
2. **APIs & Services** → **Library** → search **Cloud Billing API** → **Enable**.
3. **APIs & Services** → **Credentials** → **Create credentials** → **API key**.
4. Edit the key → **API restrictions** → **Restrict key** → select only **Cloud Billing API** → **Save**.
5. Add it to `P05/scraper/.env` as `GCP_API_KEY=<your key>`.

## Running locally

From `P05`, with Docker Desktop running:

```bash
docker compose up --build -d backend   # start the backend
docker compose run --rm scraper        # scrape once (rebuild first with: docker compose build scraper)
curl http://localhost:3000/pricing     # read the data
docker compose down                    # stop (add -v to also delete the database)
```

Expected scraper log: `azure: … scraped, … new` and `gcp: … scraped, … new`.
Every run adds a new snapshot with its own timestamp, so the price history is kept.

## Snapshot of the knowledge base

While the backend is running:

```bash
curl http://localhost:3000/pricing -o knowledge-base-snapshot.json
```

## Publishing the images (after changes)

From `/P05`:

```bash
docker build -t martiel3/scad-p05-scraper:latest scraper
docker build -t martiel3/scad-p05-backend:latest backend
docker build -t martiel3/scad-p05-frontend:latest frontend
docker login
docker push martiel3/scad-p05-scraper:latest
docker push martiel3/scad-p05-backend:latest
docker push martiel3/scad-p05-frontend:latest
```

Images:

- https://hub.docker.com/r/martiel3/scad-p05-scraper
- https://hub.docker.com/r/martiel3/scad-p05-backend
- https://hub.docker.com/r/martiel3/scad-p05-frontend
