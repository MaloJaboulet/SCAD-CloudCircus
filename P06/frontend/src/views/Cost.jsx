import { useEffect, useState } from 'react';
import { api, bytes, configurationLabel, formatRatio } from '../api.js';
import { Field, Out, Section, Table, useRun } from '../ui.jsx';

const formatCost = (amount, currency) => {
  if (amount == null) return '–';
  return `${currency} ${Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatDuration = (durationMs) => (
  durationMs == null ? '–' : (Math.trunc(Number(durationMs) * 1_000) / 1_000).toFixed(3)
);

const sourceLabels = {
  measured: 'Measured',
  extrapolated: 'Extrapolated',
  benchmark: 'Full benchmark',
  'sample-benchmark': 'Sample benchmark',
  unavailable: 'Unavailable',
};

const renderCostTable = (costReport, showSource = false) => (
  <>
    <p>
      Estimated total: {costReport.cheapestIndex != null
        ? formatCost(costReport.items[costReport.cheapestIndex]?.totalCost, costReport.currency)
        : '–'}
      {' | cheapest: '}
      {configurationLabel(costReport.items[costReport.cheapestIndex]?.configuration) || '–'}
    </p>
    <Table
      head={['configuration', ...(showSource ? ['source'] : []), 'stored', 'temp reserved', 'peak', 'ratio', 'avg search ms', 'memory', 'compute', 'total']}
      rows={costReport.items.map((costItem) => [
        configurationLabel(costItem.configuration),
        ...(showSource ? [sourceLabels[costItem.estimationSource] ?? '–'] : []),
        bytes(costItem.storedBytes),
        bytes(costItem.reservedTemporaryBytes),
        bytes(costItem.peakMemoryBytes),
        formatRatio(costItem.compressionRatio),
        formatDuration(costItem.avgSearchDurationMs),
        formatCost(costItem.memoryCost, costReport.currency),
        costItem.estimationSource === 'unavailable' ? '–' : formatCost(costItem.computeCost, costReport.currency),
        costItem.estimationSource === 'unavailable' ? '–' : formatCost(costItem.totalCost, costReport.currency),
      ])}
    />
    {costReport.items.some((item) => item.estimationSource === 'unavailable') && (
      <p className="note">Unavailable rows use uncompressed size as a placeholder. They lack search measurements and are excluded from the comparison.</p>
    )}
  </>
);

export function Cost() {
  const [storageDurationDays, setStorageDurationDays] = useState('');
  const [searchesPerDay, setSearchesPerDay] = useState('');
  const [costReportState, runCostReport] = useRun();
  const [algorithmsState, runAlgorithms] = useRun();
  const [assumptionsState, runAssumptions] = useRun();
  const [assumptionsForm, setAssumptionsForm] = useState(null);
  const [assumptionsSaveState, runSaveAssumptions] = useRun();
  const [estimateState, runEstimate] = useRun();
  const [showHelp, setShowHelp] = useState(false);
  const [algorithmSelection, setAlgorithmSelection] = useState('none');
  const [estimateLevel, setEstimateLevel] = useState(null);
  const [estimateConfigurations, setEstimateConfigurations] = useState([]);

  useEffect(() => {
        runAlgorithms(api.algorithms);
        api.getAssumptions()
            .then(setAssumptionsForm)
            .catch((error) => runAssumptions(() => Promise.reject(error)));
  }, []);

  const algorithms = Array.isArray(algorithmsState.data) ? algorithmsState.data : [];
  const selectedAlgorithm = algorithms.find(({ name }) => name === algorithmSelection);
  const selectedLevel = estimateLevel ?? selectedAlgorithm?.defaultLevel ?? '';
  const canAddSelection = ['none', 'fm-index'].includes(algorithmSelection)
    || (selectedAlgorithm != null
      && Number.isInteger(selectedLevel)
      && selectedLevel >= selectedAlgorithm.minLevel
      && selectedLevel <= selectedAlgorithm.maxLevel);

  const updateAssumptionField = (fieldName, isNumeric = false) => (event) => {
    const value = isNumeric ? Number(event.target.value) : event.target.value;
    setAssumptionsForm({ ...assumptionsForm, [fieldName]: value });
  };
  const addEstimateConfiguration = () => {
    let configuration;
    if (algorithmSelection === 'none') {
      configuration = { mode: 'none' };
    } else if (algorithmSelection === 'fm-index') {
      configuration = { mode: 'searchable', searchable: { technique: 'fm-index' } };
    } else if (selectedAlgorithm) {
      configuration = {
        mode: 'conventional',
        conventional: { algorithm: selectedAlgorithm.name, level: Number(selectedLevel) },
      };
    }
    if (!configuration) return;
    setEstimateConfigurations((current) => (
      current.some((item) => configurationLabel(item) === configurationLabel(configuration))
        ? current
        : [...current, configuration]
    ));
  };
  const runCostEstimate = () => runEstimate(async () => {
    const request = { configurations: estimateConfigurations };
    if (storageDurationDays !== '' || searchesPerDay !== '') {
      const saved = await api.getAssumptions();
      request.assumptions = {
        ...saved,
        storageDurationDays: storageDurationDays === '' ? saved.storageDurationDays : Number(storageDurationDays),
        searchesPerDay: searchesPerDay === '' ? saved.searchesPerDay : Number(searchesPerDay),
      };
    }
    return api.estimate(request);
  });

  return (
    <>
      <Section title="Cost report (current configuration)">
        <p className="note">These overrides apply to both Report and Compare costs. Leave a field blank to use its saved value.</p>
        <Field label="Storage duration days (override)">
          <input
            type="number"
            min="1"
            value={storageDurationDays}
            onChange={(event) => setStorageDurationDays(event.target.value)}
          />
        </Field>
        <Field label="Searches per day (override)">
          <input
            type="number"
            min="0"
            step="any"
            value={searchesPerDay}
            onChange={(event) => setSearchesPerDay(event.target.value)}
          />
        </Field>
        <button onClick={() => runCostReport(() => api.cost({ storageDurationDays, searchesPerDay }))}>Report</button>
        <Out s={costReportState} render={renderCostTable} />
      </Section>
      <Section title={(
        <>
          What-if estimate{' '}
          <button
            className="estimate-help"
            aria-expanded={showHelp}
            aria-controls="estimate-explanation"
            onClick={() => setShowHelp(!showHelp)}
          >
            How does this work?
          </button>
        </>
      )}>
        <div id="estimate-explanation" hidden={!showHelp}>
          <p>For each configuration, the estimator looks for past searches with the same runtime and compression settings.</p>
          <ul>
            <li><strong>Measured</strong> uses searches at the requested data size. Even at the same size, records and search patterns can differ.</li>
            <li><strong>Extrapolated</strong> uses searches at a different size and adjusts the estimate to the requested size.</li>
            <li><strong>Full benchmark</strong> tests all current records when no matching searches are available and the data fits within 20 MB.</li>
            <li><strong>Sample benchmark</strong> tests up to 20 MB of larger datasets and scales the results to the requested size.</li>
          </ul>
          <p>For hypothetical sizes, the estimator scales benchmark results to the requested size. The server caches benchmarks until records change or storage is reconfigured.</p>
        </div>
        <Out s={algorithmsState} render={() => null} />
        <Field label="Algorithm to compare">
          <select
            value={algorithmSelection}
            onChange={(event) => {
              setAlgorithmSelection(event.target.value);
              setEstimateLevel(null);
            }}
          >
            <option value="none">No compression</option>
            <option value="fm-index">FM-index</option>
            {algorithms.map((algorithmInfo) => (
              <option key={algorithmInfo.name} value={algorithmInfo.name}>{algorithmInfo.name}</option>
            ))}
          </select>
        </Field>
        {selectedAlgorithm && (
          <Field label={`Level (${selectedAlgorithm.minLevel}–${selectedAlgorithm.maxLevel})`}>
            <input
              type="number"
              step="1"
              min={selectedAlgorithm.minLevel}
              max={selectedAlgorithm.maxLevel}
              value={selectedLevel}
              onChange={(event) => setEstimateLevel(event.target.value === '' ? '' : Number(event.target.value))}
            />
          </Field>
        )}
        <button disabled={!canAddSelection} onClick={addEstimateConfiguration}>Add to comparison</button>
        {estimateConfigurations.length > 0 ? (
          <ul aria-label="Algorithms in cost comparison">
            {estimateConfigurations.map((configuration, index) => (
              <li key={`${configurationLabel(configuration)}-${index}`}>
                {configurationLabel(configuration)}{' '}
                <button onClick={() => setEstimateConfigurations((current) => current.filter((_, itemIndex) => itemIndex !== index))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="note">Add one or more algorithms to compare their estimated costs.</p>}
        <button disabled={estimateState.loading || estimateConfigurations.length === 0} onClick={runCostEstimate}>Compare costs</button>
        <Out s={estimateState} render={(report) => renderCostTable(report, true)} />
      </Section>
      <Section title="Assumptions">
        <Out s={assumptionsState} />
        {assumptionsForm && (
          <>
            <Field label="Currency">
              <input value={assumptionsForm.currency} onChange={updateAssumptionField('currency')} />
            </Field>
            <Field label="Region">
              <input value={assumptionsForm.region} onChange={updateAssumptionField('region')} />
            </Field>
            <Field label="Storage duration days">
              <input
                type="number"
                min="1"
                value={assumptionsForm.storageDurationDays}
                onChange={updateAssumptionField('storageDurationDays', true)}
              />
            </Field>
            <Field label="Searches per day">
              <input
                type="number"
                min="0"
                step="any"
                value={assumptionsForm.searchesPerDay}
                onChange={updateAssumptionField('searchesPerDay', true)}
              />
            </Field>
            <Field label="RAM price per GB-month">
              <input
                type="number"
                min="0"
                step="any"
                value={assumptionsForm.ramPricePerGbMonth}
                onChange={updateAssumptionField('ramPricePerGbMonth', true)}
              />
            </Field>
            <Field label="CPU price per vCPU-hour">
              <input
                type="number"
                min="0"
                step="any"
                value={assumptionsForm.cpuPricePerVcpuHour}
                onChange={updateAssumptionField('cpuPricePerVcpuHour', true)}
              />
            </Field>
            <Field label="Pricing source">
              <input value={assumptionsForm.pricingSource || ''} onChange={updateAssumptionField('pricingSource')} />
            </Field>
            <button onClick={() => runSaveAssumptions(() => api.putAssumptions(assumptionsForm))}>
              Save assumptions
            </button>
            <Out s={assumptionsSaveState} render={() => <p className="note">saved</p>} />
          </>
        )}
      </Section>
    </>
  );
}
