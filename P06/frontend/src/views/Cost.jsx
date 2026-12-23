import { useEffect, useState } from 'react';
import { api, bytes, configurationLabel } from '../api.js';
import { Field, Out, Section, Table, useRun } from '../ui.jsx';

const formatCost = (amount, currency) => {
  if (amount == null) return '–';
  const isChf = currency === 'CHF';
  const roundedAmount = isChf ? Math.round(Number(amount) * 20) / 20 : Number(amount);
  const fractionDigits = isChf ? 2 : 12;
  return `${currency} ${roundedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: fractionDigits })}`;
};

const formatDuration = (durationMs) => (
  durationMs == null ? '–' : (Math.trunc(Number(durationMs) * 1_000) / 1_000).toFixed(3)
);

const renderCostTable = (costReport) => (
  <>
    <p>
      Estimated total: {costReport.cheapestIndex != null
        ? formatCost(costReport.items[costReport.cheapestIndex]?.totalCost, costReport.currency)
        : '–'}
      {' · cheapest: '}
      {configurationLabel(costReport.items[costReport.cheapestIndex]?.configuration) || '–'}
    </p>
    <Table
      head={['configuration', 'stored', 'temp reserved', 'peak', 'ratio', 'avg search ms', 'memory', 'compute', 'total']}
      rows={costReport.items.map((costItem) => [
        configurationLabel(costItem.configuration),
        bytes(costItem.storedBytes),
        bytes(costItem.reservedTemporaryBytes),
        bytes(costItem.peakMemoryBytes),
        costItem.compressionRatio,
        formatDuration(costItem.avgSearchDurationMs),
        formatCost(costItem.memoryCost, costReport.currency),
        formatCost(costItem.computeCost, costReport.currency),
        formatCost(costItem.totalCost, costReport.currency),
      ])}
    />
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
  const runCostEstimate = () => runEstimate(() => api.estimate({ configurations: estimateConfigurations }));

  return (
    <>
      <Section title="Cost report (current configuration)">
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
      <Section title="What-if estimate">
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
        <button disabled={estimateConfigurations.length === 0} onClick={runCostEstimate}>Compare costs</button>
        <Out s={estimateState} render={renderCostTable} />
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
