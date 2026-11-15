// Data sources of the scraper. Every fetchXxx() function returns rows in the format the
// backend expects for POST /pricing:
// { provider, instance_type, gpu_ram, price_usd_h, source_url, timestamp }

// --- Settings ---
const config = {
	// Regions that count as "Europe". For every instance type only the cheapest price
	// across these regions is kept (the backend stores one price per type and run).
	regions: {
		azure: ['switzerlandnorth', 'westeurope', 'northeurope'],
		gcp: ['europe-west6', 'europe-west1', 'europe-west4'] // Zurich, Belgium, Netherlands
	},
	delayMs: 1500,
	userAgent: 'SCAD-P05-Student-Scraper/0.1 (Uni-Projekt)'
	// API keys must only come from environment variables, never from code or Git.
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Polite HTTP GET: sends a User-Agent, fails on non-2xx responses and waits
 * `config.delayMs` after every request so that we never hammer a server.
 *
 * @param {string} url - URL to request.
 * @param {(response: Response) => Promise<any>} parse - How to read the body (json/text).
 * @param {RequestInit} [options] - Optional fetch options.
 * @returns {Promise<any>} The parsed response body.
 */
async function politeFetch(url, parse, options = {}) {
	const response = await fetch(url, {
		...options,
		headers: { ...options.headers, 'User-Agent': config.userAgent }
	});
	if (!response.ok) {
		// Log the URL without query string so that API keys never end up in the logs.
		const { origin, pathname } = new URL(url);
		throw new Error(`HTTP error ${response.status} for ${origin}${pathname}`);
	}
	const data = await parse(response);
	await sleep(config.delayMs);
	return data;
}

const politeFetchJson = (url, options) => politeFetch(url, (r) => r.json(), options);
const politeFetchText = (url, options) => politeFetch(url, (r) => r.text(), options);

// =====================================================================================
// Azure
// =====================================================================================
//
// Two sources are combined:
//  1. Azure Retail Prices API (prices.azure.com): spot prices per VM size. It does NOT
//     contain GPU memory.
//  2. Microsoft's official Azure docs (GitHub repo MicrosoftDocs/azure-compute-docs):
//     every GPU VM series page has an "Accelerators" table with the GPU memory per size.
//
// API docs: https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices

const AZURE_URL = 'https://prices.azure.com/api/retail/prices';

// Directory of the GPU VM series pages (GitHub API listing + raw markdown files).
const AZURE_DOCS_LISTING_URL =
	'https://api.github.com/repos/MicrosoftDocs/azure-compute-docs/contents/articles/virtual-machines/sizes/gpu-accelerated';

/**
 * Extracts the "Accelerators" table from one Azure VM series page (markdown).
 * Expected table rows look like: `| Standard_NC48ads_A100_v4 | 2 | 160 |`
 * where the last column is the TOTAL accelerator memory of the VM size in GB.
 *
 * @param {string} markdown - Raw markdown of a series page.
 * @returns {Map<string, number>} VM size name (e.g. "Standard_NC48ads_A100_v4") -> GPU memory in GB.
 */
function parseAcceleratorTable(markdown) {
	const result = new Map();

	// The section starts at the "Accelerators" tab heading and ends at the next "---" line.
	const start = markdown.indexOf('### [Accelerators]');
	if (start === -1) return result;
	const end = markdown.indexOf('\n---', start);
	const section = markdown.slice(start, end === -1 ? undefined : end);

	for (const line of section.split('\n')) {
		// "| name | qty | memory |" -> ['', name, qty, memory, '']
		const cells = line.split('|').map((cell) => cell.trim());
		if (cells.length < 4 || !cells[1].startsWith('Standard_')) continue;

		const memoryGb = parseFloat(cells[3].replace(/,/g, ''));
		if (Number.isFinite(memoryGb)) {
			result.set(cells[1], memoryGb);
		}
	}
	return result;
}

/**
 * Builds a lookup of GPU memory for all Azure GPU VM sizes by reading every
 * "*-series.md" page in the official docs repository.
 *
 * @returns {Promise<Map<string, number>>} VM size name -> total GPU memory in GB.
 */
async function loadAzureGpuMemory() {
	const files = await politeFetchJson(AZURE_DOCS_LISTING_URL);
	const gpuMemory = new Map();

	for (const file of files) {
		if (file.type !== 'file' || !file.name.endsWith('-series.md')) continue;
		const markdown = await politeFetchText(file.download_url);
		for (const [size, memoryGb] of parseAcceleratorTable(markdown)) {
			gpuMemory.set(size, memoryGb);
		}
	}

	console.log(`Azure docs: GPU memory known for ${gpuMemory.size} VM sizes`);
	return gpuMemory;
}

/**
 * Fetches Linux spot prices of all Azure GPU VM sizes in the configured European regions.
 *
 * - Only sizes that appear in the Azure docs "Accelerators" tables are kept (= GPU VMs).
 * - Per VM size only the cheapest price across all regions is returned.
 *
 * @returns {Promise<Array<{provider: string, instance_type: string, gpu_ram: number,
 *   price_usd_h: number, source_url: string, timestamp: string}>>}
 */
export async function fetchAzure() {
	const timestamp = new Date().toISOString();
	const gpuMemory = await loadAzureGpuMemory();

	const cheapest = new Map();

	for (const region of config.regions.azure) {
		const filter =
			`serviceName eq 'Virtual Machines' and armRegionName eq '${region}'` +
			` and contains(skuName,'Spot') and contains(armSkuName,'Standard_N')`;
		let url = `${AZURE_URL}?$filter=${encodeURIComponent(filter)}`;

		while (url) {
			const data = await politeFetchJson(url);

			for (const item of data.Items) {
				if (item.type !== 'Consumption') continue;
				if (item.productName.includes('Windows')) continue;
				if (item.currencyCode !== 'USD' || item.unitOfMeasure !== '1 Hour') continue;
				if (!(item.retailPrice > 0)) continue;

				const gpuRam = gpuMemory.get(item.armSkuName);
				if (gpuRam === undefined) continue;

				const known = cheapest.get(item.armSkuName);
				if (!known || item.retailPrice < known.price_usd_h) {
					cheapest.set(item.armSkuName, {
						provider: 'azure',
						instance_type: item.armSkuName,
						gpu_ram: gpuRam,
						price_usd_h: item.retailPrice,
						source_url: AZURE_URL,
						timestamp
					});
				}
			}
			url = data.NextPageLink;
		}
	}

	return [...cheapest.values()];
}

// =====================================================================================
// Google Cloud
// =====================================================================================
//
// Cloud Billing Catalog API: lists every SKU of a service with its price. Needs an API key
// in the environment variable GCP_API_KEY.
// Docs: https://cloud.google.com/billing/v1/how-tos/catalog-api

// Service ID of "Compute Engine" in the Catalog API.
const GCP_URL = 'https://cloudbilling.googleapis.com/v1/services/6F81-5844-456A/skus';

// Neither the Catalog API nor the Compute Engine API provides GPU memory, so it comes from
// the GPU table in Google's docs (memory per single GPU):
// https://docs.cloud.google.com/compute/docs/gpus
const GCP_GPU_MEMORY_GB = [
	{ model: 'NVIDIA Vera Rubin VR200', match: /VR200|Vera Rubin/i, gb: 288 },
	{ model: 'NVIDIA GB300', match: /GB300/i, gb: 279 },
	{ model: 'NVIDIA GB200', match: /GB200/i, gb: 186 },
	{ model: 'NVIDIA B200', match: /\bB200\b/i, gb: 180 },
	{ model: 'NVIDIA H200', match: /H200/i, gb: 141 },
	{ model: 'NVIDIA H100', match: /H100/i, gb: 80 },
	{ model: 'NVIDIA A100 80GB', match: /A100 80GB/i, gb: 80 },
	{ model: 'NVIDIA A100 40GB', match: /A100/i, gb: 40 },
	{ model: 'NVIDIA RTX PRO 6000', match: /RTX ?PRO ?6000/i, gb: 96 },
	{ model: 'NVIDIA L4', match: /\bL4\b/i, gb: 24 },
	{ model: 'NVIDIA T4', match: /\bT4\b/i, gb: 16 },
	{ model: 'NVIDIA V100', match: /V100/i, gb: 16 },
	{ model: 'NVIDIA P4', match: /\bP4\b/i, gb: 8 }
];

/**
 * Fetches spot prices of Google Cloud GPUs in the configured European regions.
 * Per GPU model only the cheapest price across all regions is returned.
 *
 * @returns {Promise<Array<{provider: string, instance_type: string, gpu_ram: number,
 *   price_usd_h: number, source_url: string, timestamp: string}>>}
 */
export async function fetchGcp() {
	const apiKey = process.env.GCP_API_KEY;
	if (!apiKey) throw new Error('Environment variable GCP_API_KEY is not set');

	const timestamp = new Date().toISOString();
	const cheapest = new Map();

	let pageToken = '';
	do {
		const url = `${GCP_URL}?key=${apiKey}&pageSize=5000&pageToken=${pageToken}`;
		const data = await politeFetchJson(url);

		for (const sku of data.skus ?? []) {
			if (sku.category?.resourceGroup !== 'GPU') continue;
			if (sku.category?.usageType !== 'Preemptible') continue;
			if (/workstation/i.test(sku.description)) continue;
			if (!sku.serviceRegions?.some((r) => config.regions.gcp.includes(r))) continue;

			const gpu = GCP_GPU_MEMORY_GB.find((g) => g.match.test(sku.description));
			if (!gpu) continue;

			const expression = sku.pricingInfo?.[0]?.pricingExpression;
			const unitPrice = expression?.tieredRates?.at(-1)?.unitPrice;
			if (!unitPrice || unitPrice.currencyCode !== 'USD' || expression.usageUnit !== 'h') continue;
			const price = Number(unitPrice.units ?? 0) + (unitPrice.nanos ?? 0) / 1e9;
			if (!(price > 0)) continue;

			const known = cheapest.get(gpu.model);
			console.log(gpu.model, '|', sku.description, '|', sku.serviceRegions.join(','), '|', price);
			if (!known || price < known.price_usd_h) {
				cheapest.set(gpu.model, {
					provider: 'gcp',
					instance_type: gpu.model,
					gpu_ram: gpu.gb,
					price_usd_h: price,
					source_url: GCP_URL,
					timestamp
				});
			}
		}
		pageToken = data.nextPageToken;
	} while (pageToken);

	return [...cheapest.values()];
}

// --- Computeprices: marketplace = SECONDARY source (mention this in the provenance) ---
// Example: https://computeprices.com/providers/nebius/gpus/h200
export async function fetchComputeprices() {
	const rows = [];
	// TODO: Read robots.txt and terms of use
	// TODO: Check in the browser dev tools (Network tab) whether the page loads JSON.
	//       If yes: fetch that URL with politeFetchJson. If not: parse HTML (e.g. with cheerio).
	// TODO: Decide which providers/GPUs we want from there
	return rows;
}
