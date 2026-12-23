import { useState } from 'react';
import { api, bytes } from '../api.js';
import { Field, Out, Section, Table, useRun } from '../ui.jsx';

export function Metrics() {
  const [metricsFilters, setMetricsFilters] = useState({
    operation: '',
    mode: '',
    groupBy: 'none',
    from: '',
    to: '',
  });
  const [metricsState, runMetrics] = useRun();

  const updateMetricsFilter = (fieldName) => (event) => {
    setMetricsFilters({ ...metricsFilters, [fieldName]: event.target.value });
  };
  const toIsoTimestamp = (dateTimeValue) => (
    dateTimeValue ? new Date(dateTimeValue).toISOString() : ''
  );
  const renderSelect = (fieldName, options) => (
    <select value={metricsFilters[fieldName]} onChange={updateMetricsFilter(fieldName)}>
      {options.map((option) => (
        <option key={option} value={option}>{option || 'any'}</option>
      ))}
    </select>
  );

  return (
    <Section title="Aggregated metrics">
      <Field label="Operation">
        {renderSelect('operation', ['', 'ingest', 'search', 'count', 'reconfigure'])}
      </Field>
      <Field label="Mode">
        {renderSelect('mode', ['', 'none', 'conventional', 'searchable', 'computable'])}
      </Field>
      <Field label="Group by">
        {renderSelect('groupBy', ['none', 'operation', 'mode', 'algorithm'])}
      </Field>
      <Field label="From">
        <input type="datetime-local" value={metricsFilters.from} onChange={updateMetricsFilter('from')} />
      </Field>
      <Field label="To">
        <input type="datetime-local" value={metricsFilters.to} onChange={updateMetricsFilter('to')} />
      </Field>
      <button
        onClick={() => runMetrics(() => api.metrics({
          ...metricsFilters,
          from: toIsoTimestamp(metricsFilters.from),
          to: toIsoTimestamp(metricsFilters.to),
        }))}
      >
        Load
      </button>
      <Out
        s={metricsState}
        render={(metricsResult) => (
          <Table
            head={['group', 'count', 'avg ms', 'p50', 'p95', 'max', 'raw processed', 'stored', 'decompressions', 'peak temp']}
            rows={metricsResult.groups.map((metricGroup) => [
              Object.entries(metricGroup.key || {}).map(([key, value]) => `${key}=${value}`).join(', ') || 'all',
              metricGroup.count,
              metricGroup.durationMs.avg,
              metricGroup.durationMs.p50,
              metricGroup.durationMs.p95,
              metricGroup.durationMs.max,
              bytes(metricGroup.rawBytesProcessed),
              bytes(metricGroup.storedBytes),
              metricGroup.decompressionCount,
              bytes(metricGroup.peakTemporaryMemoryBytes),
            ])}
          />
        )}
      />
    </Section>
  );
}