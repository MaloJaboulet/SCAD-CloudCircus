import { useState } from 'react';
import { api, bytes } from '../api.js';
import { Field, Out, Section, useRun } from '../ui.jsx';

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
      <p className="note">Filter by the operation that produced each event. Leave as “any” to include all operations.</p>
      <Field label="Mode">
        {renderSelect('mode', ['', 'none', 'conventional', 'searchable'])}
      </Field>
      <p className="note">Filter by the compression mode used for each event. “Any” includes every mode.</p>
      <Field label="Group by">
        {renderSelect('groupBy', ['none', 'operation', 'mode', 'algorithm'])}
      </Field>
      <p className="note">Split results by operation, mode, or algorithm. “None” combines matching events into one group.</p>
      <Field label="From">
        <input type="datetime-local" value={metricsFilters.from} onChange={updateMetricsFilter('from')} />
      </Field>
      <p className="note">Include events at or after this time.</p>
      <Field label="To">
        <input type="datetime-local" value={metricsFilters.to} onChange={updateMetricsFilter('to')} />
      </Field>
      <p className="note">Include events before this time.</p>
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
          <div className="metrics-results" aria-label="Aggregated metric results">
            {metricsResult.groups.length === 0 ? (
              <p className="metrics-empty">No events match these filters.</p>
            ) : metricsResult.groups.map((metricGroup, index) => {
              const groupName = Object.entries(metricGroup.key || {})
                .map(([key, value]) => `${key}=${value}`)
                .join(', ') || 'All matching events';

              return (
                <article className="metrics-result-card" key={index}>
                  <header className="metrics-result-heading">
                    <span>Group {index + 1}</span>
                    <h3>{groupName}</h3>
                  </header>
                  <div className="metrics-result-stats" aria-label="Duration and event statistics">
                    <div className="metrics-result-stat metrics-result-stat-primary">
                      <span>Events</span>
                      <strong>{metricGroup.count}</strong>
                    </div>
                    <div className="metrics-result-stat">
                      <span>Average duration</span>
                      <strong>{metricGroup.durationMs.avg} ms</strong>
                    </div>
                    <div className="metrics-result-stat">
                      <span>P50 duration</span>
                      <strong>{metricGroup.durationMs.p50} ms</strong>
                    </div>
                    <div className="metrics-result-stat">
                      <span>P95 duration</span>
                      <strong>{metricGroup.durationMs.p95} ms</strong>
                    </div>
                    <div className="metrics-result-stat">
                      <span>Max duration</span>
                      <strong>{metricGroup.durationMs.max} ms</strong>
                    </div>
                  </div>
                  <dl className="metrics-result-details">
                    <div>
                      <dt>Raw processed</dt>
                      <dd>{bytes(metricGroup.rawBytesProcessed)}</dd>
                    </div>
                    <div>
                      <dt>Stored data</dt>
                      <dd>{bytes(metricGroup.storedBytes)}</dd>
                    </div>
                    <div>
                      <dt>Decompressions</dt>
                      <dd>{metricGroup.decompressionCount}</dd>
                    </div>
                    <div>
                      <dt>Peak temporary memory</dt>
                      <dd>{bytes(metricGroup.peakTemporaryMemoryBytes)}</dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>
        )}
      />
      <details className="note">
        <summary>What do these results mean?</summary>
        <ul>
          <li><strong>Group:</strong> The selected grouping values; “all” means the results are not split into groups.</li>
          <li><strong>Events:</strong> Number of metric events in the group.</li>
          <li><strong>Average duration:</strong> The mean time taken by the operations, in milliseconds.</li>
          <li><strong>P50 duration:</strong> The median duration; half of the operations took this long or less.</li>
          <li><strong>P95 duration:</strong> 95% of the operations took this long or less.</li>
          <li><strong>Max duration:</strong> The longest operation duration in the group.</li>
          <li><strong>Raw processed:</strong> Total raw data size reported by the events; processing the same data again adds to this total again.</li>
          <li><strong>Stored data:</strong> Total stored data size reported by the events.</li>
          <li><strong>Decompressions:</strong> Number of operations that needed to decompress data.</li>
          <li><strong>Peak temporary memory:</strong> Largest temporary-memory use reported by any operation in the group.</li>
        </ul>
      </details>
    </Section>
  );
}