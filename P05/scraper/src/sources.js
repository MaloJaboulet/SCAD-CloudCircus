// Data sources of the scraper. Every fetchXxx() function returns rows in the format the
// backend expects for POST /pricing:
// { provider, instance_type, gpu_ram, price_usd_h, source_url, timestamp }

// --- Settings ---
const config = {
	// Regions that count as "Europe". For every instance type only the cheapest price
	// across these regions is kept (the backend stores one price per type and run).
	regions: {
		azure: ['switzerlandnorth', 'westeurope', 'northeurope'],
		aws: ['eu-central-2', 'eu-central-1', 'eu-west-1']
	},
	delayMs: 1500,
	userAgent: 'SCAD-P05-Student-Scraper/0.1 (Uni-Projekt)'
	// AWS credentials must only come from environment variables, never from code or Git.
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
		throw new Error(`HTTP error ${response.status} for ${url}`);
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
// Two primary sources are combined:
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

	// instance_type -> row with the lowest price seen so far
	const cheapest = new Map();

	for (const region of config.regions.azure) {
		// Server-side filter: spot VMs of the N-series (GPU families NC, ND, NV, ...) in one region.
		// This keeps the number of result pages small.
		const filter =
			`serviceName eq 'Virtual Machines' and armRegionName eq '${region}'` +
			` and contains(skuName,'Spot') and contains(armSkuName,'Standard_N')`;
		let url = `${AZURE_URL}?$filter=${encodeURIComponent(filter)}`;

		// The API returns results in pages; "NextPageLink" points to the next one (null on the last).
		while (url) {
			const data = await politeFetchJson(url);

			for (const item of data.Items) {
				if (item.type !== 'Consumption') continue; // skip DevTest duplicates
				if (item.productName.includes('Windows')) continue; // compare Linux prices only
				if (item.currencyCode !== 'USD' || item.unitOfMeasure !== '1 Hour') continue;
				if (!(item.retailPrice > 0)) continue;

				const gpuRam = gpuMemory.get(item.armSkuName);
				if (gpuRam === undefined) continue; // not a GPU size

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

// --- AWS: DescribeSpotPriceHistory (probably needs credentials) ---
// Docs: https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/using-spot-instances-history.html
export async function fetchAws() {
	const rows = [];
	// TODO: Clarify whether we have credentials. Otherwise take AWS prices from Computeprices.
	// TODO: Add @aws-sdk/client-ec2 to package.json
	// TODO: One EC2Client per region, DescribeSpotPriceHistoryCommand for GPU instance types,
	//       ProductDescriptions ['Linux/UNIX'], take the latest price per instance type.
	//       (DescribeInstanceTypes returns GpuInfo with the GPU memory.)
	return rows;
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
