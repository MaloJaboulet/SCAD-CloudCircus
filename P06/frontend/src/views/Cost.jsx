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

  useEffect(() => {
    api.getAssumptions()
      .then(setAssumptionsForm)
      .catch((error) => runAssumptions(() => Promise.reject(error)));
  }, []);

  const updateAssumptionField = (fieldName, isNumeric = false) => (event) => {
    const value = isNumeric ? Number(event.target.value) : event.target.value;
    setAssumptionsForm({ ...assumptionsForm, [fieldName]: value });
  };
  const runCostEstimate = () => runEstimate(() => api.estimate(JSON.parse(estimateRequestJson)));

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
        <Field label="CostEstimateRequest (JSON)">
          <textarea rows={12} value={estimateRequestJson} onChange={(event) => setEstimateRequestJson(event.target.value)} />
        </Field>
        <button onClick={runCostEstimate}>Estimate</button>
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
