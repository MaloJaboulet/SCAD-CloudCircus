import { client } from './api-client/client.gen.ts';
import {
  aggregateMetrics,
  clearRecords,
  countMatches,
  estimateCosts,
  getConfiguration,
  getCost,
  getCostAssumptions,
  getHealth,
  getStatus,
  ingestRecords,
  listAlgorithms,
  listConfigurations,
  reconfigure,
  search,
  updateCostAssumptions,
} from './api-client/index.ts';

client.setConfig({ baseUrl: '/api' });

async function unwrap(apiResult) {
  const { data: responseData, error: requestError, response: httpResponse } = await apiResult;
  if (!httpResponse) {
    if (requestError instanceof Error) throw requestError;
    if (requestError != null) throw new Error(String(requestError));
    return responseData ?? null;
  }
  if (!httpResponse.ok) {
    const errorDetails = requestError && typeof requestError === 'object'
      ? [requestError.title, requestError.detail].filter(Boolean).join(': ')
      : '';
    throw new Error(`${httpResponse.status} ${errorDetails || httpResponse.statusText}`);
  }
  if (httpResponse.status === 204) return null;
  return responseData === undefined ? null : responseData;
}

function cleanQuery(queryParameters) {
  return Object.fromEntries(Object.entries(queryParameters || {}).filter(([, queryValue]) => queryValue !== '' && queryValue != null));
}

export const api = {
  health: () => unwrap(getHealth()),
  status: () => unwrap(getStatus()),
  configurations: () => unwrap(listConfigurations()),
  algorithms: () => unwrap(listAlgorithms()),
  getConfiguration: () => unwrap(getConfiguration()),
  reconfigure: (requestBody) => unwrap(reconfigure({ body: requestBody })),
  ingest: (records) => unwrap(ingestRecords({ body: { records } })),
  ingestFile: async (file) => {
    const bytes = await file.arrayBuffer();
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
    } catch {
      text = new TextDecoder('windows-1252').decode(bytes).replace(/^\uFEFF/, '');
    }
    const records = text.split(/\r\n|\n|\r/).filter((record) => record.length > 0);
    if (records.length === 0) throw new Error('File must contain at least one non-empty record.');
    return unwrap(ingestRecords({ body: { records } }));
  },
  clear: () => unwrap(clearRecords()),
  search: (requestBody) => unwrap(search({ body: requestBody })),
  count: (requestBody) => unwrap(countMatches({ body: requestBody })),
  cost: (queryParameters) => unwrap(getCost({ query: cleanQuery(queryParameters) })),
  getAssumptions: () => unwrap(getCostAssumptions()),
  putAssumptions: (requestBody) => unwrap(updateCostAssumptions({ body: requestBody })),
  estimate: (requestBody) => unwrap(estimateCosts({ body: requestBody })),
  metrics: (queryParameters) => unwrap(aggregateMetrics({ query: cleanQuery(queryParameters) })),
};

export function configurationLabel(configuration) {
  if (!configuration) return '';
  let configurationLabel = configuration.mode;
  if (configuration.conventional) configurationLabel += ` ${configuration.conventional.algorithm} L${configuration.conventional.level}`;
  if (configuration.searchable) configurationLabel += ` ${configuration.searchable.technique}`;
  return configurationLabel;
}

export { configurationLabel as cfgLabel };

export function formatRatio(ratio) {
  return ratio == null ? '' : Number(ratio).toFixed(2);
}

export function bytes(byteCount) {
  if (byteCount == null) return '';
  const unitLabels = ['B', 'KB', 'MB', 'GB', 'TB'];
  let unitIndex = 0;
  let convertedByteCount = Number(byteCount);
  while (convertedByteCount >= 1024 && unitIndex < unitLabels.length - 1) { convertedByteCount /= 1024; unitIndex++; }
  return `${convertedByteCount.toFixed(unitIndex ? 2 : 0)} ${unitLabels[unitIndex]}`;
}
