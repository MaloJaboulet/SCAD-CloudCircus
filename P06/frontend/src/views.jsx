import React, { useEffect, useState } from 'react';
import { api, configurationLabel, bytes } from './api.js';
import { useRun, Out, Field, Section, Table, Exec } from './ui.jsx';

export function Status() {
  const [healthState, runHealth] = useRun();
  const [statusState, runStatus] = useRun();
  const loadStatusData = () => { runHealth(api.health); runStatus(api.status); };
  useEffect(loadStatusData, []);
  return (
    <>
      <Section title="Health">
        <Out s={healthState} render={(healthData) => <p>{healthData.status}{healthData.version ? ` · v${healthData.version}` : ''}</p>} />
      </Section>
      <Section title="Status">
        <button onClick={loadStatusData}>Refresh</button>
        <Out s={statusState} render={(statusData) => (
          <Table head={['key', 'value']} rows={[
            ['configuration', configurationLabel(statusData.configuration)],
            ['records', statusData.recordCount],
            ['raw size', bytes(statusData.rawSizeBytes)],
            ['stored size', bytes(statusData.storedSizeBytes)],
            ['compression ratio', statusData.compressionRatio],
            ['reserved temp RAM', bytes(statusData.reservedTemporaryBytes)],
            ['updated', statusData.updatedAt],
          ]} />
        )} />
      </Section>
    </>
  );
}

export function Records() {
  const [recordText, setRecordText] = useState('2026-11-01 INFO service started\n2026-11-01 ERROR out of memory');
  const [recordFile, setRecordFile] = useState(null);
  const [ingestState, runIngest] = useRun();
  const [fileIngestState, runFileIngest] = useRun();
  const [clearState, runClear] = useRun();
  const submitRecords = () => runIngest(() => api.ingest(recordText.split('\n').filter((record) => record.length)));
  const uploadRecordsFile = () => recordFile && runFileIngest(() => api.ingestFile(recordFile));
  return (
    <>
      <Section title="Ingest records">
        <Field label="One record per line">
          <textarea rows={8} value={recordText} onChange={(event) => setRecordText(event.target.value)} />
        </Field>
        <button onClick={submitRecords}>Ingest</button>
        <Out s={ingestState} render={(ingestResult) => (
          <>
            <p>{ingestResult.ingestedRecords} records · raw {bytes(ingestResult.rawBytes)} · stored {bytes(ingestResult.storedBytes)}</p>
            <Exec e={ingestResult.execution} />
          </>
        )} />
      </Section>
      <Section title="Upload records file">
        <Field label="One record per line">
          <input type="file" accept=".txt,.log,text/plain" onChange={(event) => setRecordFile(event.target.files?.[0] ?? null)} />
        </Field>
        <button disabled={!recordFile} onClick={uploadRecordsFile}>Upload and ingest</button>
        <Out s={fileIngestState} render={(ingestResult) => (
          <>
            <p>{ingestResult.ingestedRecords} records · raw {bytes(ingestResult.rawBytes)} · stored {bytes(ingestResult.storedBytes)}</p>
            <Exec e={ingestResult.execution} />
          </>
        )} />
      </Section>
      <Section title="Delete all records">
        <button onClick={() => window.confirm('Delete ALL stored records?') && runClear(api.clear)}>Delete all</button>
        <Out s={clearState} />
      </Section>
    </>
  );
}

export function Search() {
  const [searchForm, setSearchForm] = useState({ pattern: '', patternType: 'substring', caseSensitive: true, limit: 100 });
  const [searchState, runSearch] = useRun();
  const [countState, runCount] = useRun();
  const updateSearchField = (fieldName) => (event) => setSearchForm({ ...searchForm, [fieldName]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });
  const createSearchQuery = () => ({ pattern: searchForm.pattern, patternType: searchForm.patternType, caseSensitive: searchForm.caseSensitive });
  return (
    <>
      <Section title="Search / count">
        <Field label="Pattern"><input value={searchForm.pattern} onChange={updateSearchField('pattern')} /></Field>
        <Field label="Type">
          <select value={searchForm.patternType} onChange={updateSearchField('patternType')}>
            <option>substring</option><option>regex</option>
          </select>
        </Field>
        <Field label="Case sensitive"><input type="checkbox" checked={searchForm.caseSensitive} onChange={updateSearchField('caseSensitive')} /></Field>
        <Field label="Limit (1–10000)"><input type="number" min="1" max="10000" value={searchForm.limit} onChange={updateSearchField('limit')} /></Field>
        <div className="row">
          <button disabled={!searchForm.pattern} onClick={() => runSearch(() => api.search({ ...createSearchQuery(), limit: Number(searchForm.limit) }))}>Search</button>
          <button disabled={!searchForm.pattern} onClick={() => runCount(() => api.count(createSearchQuery()))}>Count</button>
        </div>
      </Section>
      <Out s={countState} render={(countResult) => <><p>{countResult.matchCount} matches</p><Exec e={countResult.execution} /></>} />
      <Out s={searchState} render={(searchResult) => (
        <>
          <p>{searchResult.matchCount} matches{searchResult.truncated ? ' (truncated)' : ''}</p>
          <Exec e={searchResult.execution} />
          <Table head={['record', 'offset', 'snippet']} rows={searchResult.matches.map((match) => [match.recordId, match.offset, match.snippet])} />
        </>
      )} />
    </>
  );
}

export function Configuration() {
  const [currentConfigurationState, runCurrentConfiguration] = useRun();
  const [presetsState, runPresets] = useRun();
  const [algorithmsState, runAlgorithms] = useRun();
  const [reconfigurationState, runReconfiguration] = useRun();
  const [mode, setMode] = useState('');
  const [algorithm, setAlgorithm] = useState('');
  const [level, setLevel] = useState(null);
  const [technique, setTechnique] = useState('');
  const loadConfigurationData = () => { runCurrentConfiguration(api.getConfiguration); runPresets(api.configurations); runAlgorithms(api.algorithms); };
  useEffect(loadConfigurationData, []);
  const presets = Array.isArray(presetsState.data) ? presetsState.data : [];
  const algorithms = Array.isArray(algorithmsState.data) ? algorithmsState.data : [];
  const modes = [...new Set(presets.map(({ configuration }) => configuration?.mode).filter(Boolean))];
  const selectedMode = modes.includes(mode) ? mode : modes[0] ?? '';
  const techniques = [...new Set(presets
    .filter(({ configuration }) => configuration?.mode === selectedMode)
    .map(({ configuration }) => configuration?.searchable?.technique)
    .filter(Boolean))];
  const selectedTechnique = techniques.includes(technique) ? technique : techniques[0] ?? '';
  const selectedAlgorithm = algorithms.find(({ name }) => name === algorithm) ?? algorithms[0];
  const selectedLevel = level ?? selectedAlgorithm?.defaultLevel ?? '';
  const applyConfiguration = async (configuration) => { await runReconfiguration(() => api.reconfigure(configuration)); runCurrentConfiguration(api.getConfiguration); };
  const applyManualConfiguration = () => {
    const configuration = { mode: selectedMode };
    if (selectedMode === 'conventional') configuration.conventional = { algorithm: selectedAlgorithm.name, level: Number(selectedLevel) };
    if (selectedMode === 'searchable' || selectedMode === 'computable') configuration.searchable = { technique: selectedTechnique };
    applyConfiguration(configuration);
  };
  return (
    <>
      <Section title="Active configuration">
        <Out s={currentConfigurationState} render={(configuration) => <p>{configurationLabel(configuration)}</p>} />
      </Section>
      <Section title="Presets">
        <Out s={presetsState} render={(presets) => {
          if (!Array.isArray(presets)) return <p className="err">ERROR Invalid presets response: expected an array</p>;
          return (
            <table>
              <thead><tr><th>label</th><th>substring</th><th>regex</th><th>decompress</th><th /></tr></thead>
              <tbody>{presets.map((preset) => (
                <tr key={preset.label}>
                  <td>{preset.label}</td><td>{preset.supportsSubstringSearch ? 'yes' : 'no'}</td>
                  <td>{preset.supportsRegexSearch ? 'yes' : 'no'}</td><td>{preset.requiresDecompressionForSearch ? 'yes' : 'no'}</td>
                  <td><button onClick={() => applyConfiguration(preset.configuration)}>Apply</button></td>
                </tr>
              ))}</tbody>
            </table>
          );
        }} />
      </Section>
      <Section title="Algorithms">
        <Out s={algorithmsState} render={(algorithms) => {
          if (!Array.isArray(algorithms)) return <p className="err">ERROR Invalid algorithms response: expected an array</p>;
          return (
            <Table head={['name', 'min', 'max', 'default']} rows={algorithms.map((algorithmInfo) => [algorithmInfo.name, algorithmInfo.minLevel, algorithmInfo.maxLevel, algorithmInfo.defaultLevel])} />
          );
        }} />
      </Section>
      <Section title="Custom configuration">
        <Field label="Mode">
          <select value={selectedMode} onChange={(event) => setMode(event.target.value)} disabled={!modes.length}>
            {modes.map((modeOption) => <option key={modeOption} value={modeOption}>{modeOption}</option>)}
          </select>
        </Field>
        {selectedMode === 'conventional' && (
          <>
            <Field label="Algorithm">
              <select value={selectedAlgorithm?.name ?? ''} onChange={(event) => { setAlgorithm(event.target.value); setLevel(null); }} disabled={!algorithms.length}>
                {algorithms.map((algorithmInfo) => <option key={algorithmInfo.name} value={algorithmInfo.name}>{algorithmInfo.name}</option>)}
              </select>
            </Field>
            <Field label="Level"><input type="number" min={selectedAlgorithm?.minLevel} max={selectedAlgorithm?.maxLevel} value={selectedLevel} disabled={!selectedAlgorithm} onChange={(event) => {
              const value = event.target.value;
              setLevel(value === '' ? '' : Math.max(selectedAlgorithm.minLevel, Math.min(Number(value), selectedAlgorithm.maxLevel)));
            }} /></Field>
          </>
        )}
        {(selectedMode === 'searchable' || selectedMode === 'computable') && (
          <Field label="Technique">
            <select value={selectedTechnique} onChange={(event) => setTechnique(event.target.value)} disabled={!techniques.length}>
              {techniques.map((techniqueOption) => <option key={techniqueOption} value={techniqueOption}>{techniqueOption}</option>)}
            </select>
          </Field>
        )}
        <button disabled={!selectedMode || (selectedMode === 'conventional' && !selectedAlgorithm) || ((selectedMode === 'searchable' || selectedMode === 'computable') && !selectedTechnique)} onClick={applyManualConfiguration}>Apply (re-encodes all data)</button>
        <Out s={reconfigurationState} render={(reconfigurationResult) => (
          <>
            <p>{configurationLabel(reconfigurationResult.status.configuration)} · stored {bytes(reconfigurationResult.status.storedSizeBytes)} · ratio {reconfigurationResult.status.compressionRatio}</p>
            <Exec e={reconfigurationResult.execution} />
          </>
        )} />
      </Section>
    </>
  );
}

const renderCostTable = (costReport) => (
  <>
    <p>{costReport.currency} · cheapest: {costReport.cheapestIndex != null ? configurationLabel(costReport.items[costReport.cheapestIndex]?.configuration) : '–'}</p>
    <Table
      head={['configuration', 'stored', 'temp reserved', 'peak', 'ratio', 'avg search ms', 'memory', 'compute', 'total']}
      rows={costReport.items.map((costItem) => [configurationLabel(costItem.configuration), bytes(costItem.storedBytes), bytes(costItem.reservedTemporaryBytes), bytes(costItem.peakMemoryBytes),
        costItem.compressionRatio, costItem.avgSearchDurationMs, costItem.memoryCost, costItem.computeCost, costItem.totalCost])}
    />
  </>
);

export function Cost() {
  const [storageDurationDays, setStorageDurationDays] = useState('');
  const [searchesPerDay, setSearchesPerDay] = useState('');
  const [costReportState, runCostReport] = useRun();
  const [assumptionsState, runAssumptions] = useRun();
  const [assumptionsForm, setAssumptionsForm] = useState(null);
  const [assumptionsSaveState, runSaveAssumptions] = useRun();
  const [estimateState, runEstimate] = useRun();
  const [estimateRequestJson, setEstimateRequestJson] = useState(JSON.stringify({
    configurations: [
      { mode: 'none' },
      { mode: 'conventional', conventional: { algorithm: 'zstd', level: 9 } },
      { mode: 'searchable', searchable: { technique: 'fm-index' } },
    ],
  }, null, 2));
  useEffect(() => { api.getAssumptions().then(setAssumptionsForm).catch((error) => runAssumptions(() => Promise.reject(error))); }, []);
  const updateAssumptionField = (fieldName, isNumeric = false) => (event) => setAssumptionsForm({ ...assumptionsForm, [fieldName]: isNumeric ? Number(event.target.value) : event.target.value });
  const runCostEstimate = () => runEstimate(() => api.estimate(JSON.parse(estimateRequestJson)));
  return (
    <>
      <Section title="Cost report (current configuration)">
        <Field label="Storage duration days (override)"><input type="number" min="1" value={storageDurationDays} onChange={(event) => setStorageDurationDays(event.target.value)} /></Field>
        <Field label="Searches per day (override)"><input type="number" min="0" step="any" value={searchesPerDay} onChange={(event) => setSearchesPerDay(event.target.value)} /></Field>
        <button onClick={() => runCostReport(() => api.cost({ storageDurationDays, searchesPerDay }))}>Report</button>
        <Out s={costReportState} render={renderCostTable} />
      </Section>
      <Section title="What-if estimate">
        <Field label="CostEstimateRequest (JSON)"><textarea rows={12} value={estimateRequestJson} onChange={(event) => setEstimateRequestJson(event.target.value)} /></Field>
        <button onClick={runCostEstimate}>Estimate</button>
        <Out s={estimateState} render={renderCostTable} />
      </Section>
      <Section title="Assumptions">
        <Out s={assumptionsState} />
        {assumptionsForm && (
          <>
            <Field label="Currency"><input value={assumptionsForm.currency} onChange={updateAssumptionField('currency')} /></Field>
            <Field label="Region"><input value={assumptionsForm.region} onChange={updateAssumptionField('region')} /></Field>
            <Field label="Storage duration days"><input type="number" min="1" value={assumptionsForm.storageDurationDays} onChange={updateAssumptionField('storageDurationDays', true)} /></Field>
            <Field label="Searches per day"><input type="number" min="0" step="any" value={assumptionsForm.searchesPerDay} onChange={updateAssumptionField('searchesPerDay', true)} /></Field>
            <Field label="RAM price per GB-month"><input type="number" min="0" step="any" value={assumptionsForm.ramPricePerGbMonth} onChange={updateAssumptionField('ramPricePerGbMonth', true)} /></Field>
            <Field label="CPU price per vCPU-hour"><input type="number" min="0" step="any" value={assumptionsForm.cpuPricePerVcpuHour} onChange={updateAssumptionField('cpuPricePerVcpuHour', true)} /></Field>
            <Field label="Pricing source"><input value={assumptionsForm.pricingSource || ''} onChange={updateAssumptionField('pricingSource')} /></Field>
            <button onClick={() => runSaveAssumptions(() => api.putAssumptions(assumptionsForm))}>Save assumptions</button>
            <Out s={assumptionsSaveState} render={() => <p className="note">saved</p>} />
          </>
        )}
      </Section>
    </>
  );
}

export function Metrics() {
  const [metricsFilters, setMetricsFilters] = useState({ operation: '', mode: '', groupBy: 'none', from: '', to: '' });
  const [metricsState, runMetrics] = useRun();
  const updateMetricsFilter = (fieldName) => (event) => setMetricsFilters({ ...metricsFilters, [fieldName]: event.target.value });
  const toIsoTimestamp = (dateTimeValue) => (dateTimeValue ? new Date(dateTimeValue).toISOString() : '');
  const renderSelect = (fieldName, options) => (
    <select value={metricsFilters[fieldName]} onChange={updateMetricsFilter(fieldName)}>{options.map((option) => <option key={option} value={option}>{option || 'any'}</option>)}</select>
  );
  return (
    <Section title="Aggregated metrics">
      <Field label="Operation">{renderSelect('operation', ['', 'ingest', 'search', 'count', 'reconfigure'])}</Field>
      <Field label="Mode">{renderSelect('mode', ['', 'none', 'conventional', 'searchable', 'computable'])}</Field>
      <Field label="Group by">{renderSelect('groupBy', ['none', 'operation', 'mode', 'algorithm'])}</Field>
      <Field label="From"><input type="datetime-local" value={metricsFilters.from} onChange={updateMetricsFilter('from')} /></Field>
      <Field label="To"><input type="datetime-local" value={metricsFilters.to} onChange={updateMetricsFilter('to')} /></Field>
      <button onClick={() => runMetrics(() => api.metrics({ ...metricsFilters, from: toIsoTimestamp(metricsFilters.from), to: toIsoTimestamp(metricsFilters.to) }))}>Load</button>
      <Out s={metricsState} render={(metricsResult) => (
        <Table
          head={['group', 'count', 'avg ms', 'p50', 'p95', 'max', 'raw processed', 'stored', 'decompressions', 'peak temp']}
          rows={metricsResult.groups.map((metricGroup) => [
            Object.entries(metricGroup.key || {}).map(([key, value]) => `${key}=${value}`).join(', ') || 'all',
            metricGroup.count, metricGroup.durationMs.avg, metricGroup.durationMs.p50, metricGroup.durationMs.p95, metricGroup.durationMs.max,
            bytes(metricGroup.rawBytesProcessed), bytes(metricGroup.storedBytes), metricGroup.decompressionCount, bytes(metricGroup.peakTemporaryMemoryBytes),
          ])}
        />
      )} />
    </Section>
  );
}
