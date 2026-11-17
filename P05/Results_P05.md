# P05 – Cloud Knowledge Base

## What knowledge you get

Where to rent a GPU in Europe, how much GPU memory it has and what it costs per hour (spot price, USD).
With the rule of thumb **1B parameters ≈ 0.8 GB GPU memory**, this tells you which offer can load an LLM of a given size and at what price.

Each entry: `provider`, `instance_type`, `gpu_ram` (GB), `price_usd_h`, `source_url`, `timestamp`.
Entries are only appended, so the price history is kept.

## Sources

| Provider | Prices | GPU memory | One entry = |
|---|---|---|---|
| Azure | [Retail Prices API](https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices) | Accelerator tables in the [official Azure docs](https://github.com/MicrosoftDocs/azure-compute-docs) | one VM (incl. CPU/RAM) |
| Google Cloud | [Cloud Billing Catalog API](https://cloud.google.com/billing/v1/how-tos/catalog-api) | [GPU docs](https://docs.cloud.google.com/compute/docs/gpus) | one GPU (VM costs extra) |

- Regions: Europe (Zurich, West/North Europe, Belgium, Netherlands). Per offer the cheapest region is stored.
- Linux spot prices only.

## Architecture

- **Scraper** container: fetches the prices once and appends them to the SQLite database `/data/pricing.db` (meant to run daily).
- **Backend** container: serves the database via `GET /pricing`.
- **Frontend** container: displays a table with the scraped data
- Backend and Scraper mount the same volume `/data`. Google Cloud needs an API key (`GCP_API_KEY`).

How to run, build and publish: [deployment.md](deployment.md)

## Deliverables

- Snapshot of the knowledge base: [knowledge-base-snapshot.json](knowledge-base-snapshot.json)
- Container images (Docker Hub):
  - https://hub.docker.com/r/martiel3/scad-p05-scraper
  - https://hub.docker.com/r/martiel3/scad-p05-backend
  - https://hub.docker.com/r/martiel3/scad-p05-frontend
