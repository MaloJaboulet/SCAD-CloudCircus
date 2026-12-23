import { useEffect } from 'react';
import { api, bytes, configurationLabel } from '../api.js';
import { Out, Section, Table, useRun } from '../ui.jsx';

export function Status() {
  const [healthState, runHealth] = useRun();
  const [statusState, runStatus] = useRun();
  const loadStatusData = () => {
    runHealth(api.health);
    runStatus(api.status);
  };

  useEffect(loadStatusData, []);

  return (
    <>
      <Section title="Health">
        <Out
          s={healthState}
          render={(healthData) => (
            <p>
              {healthData.status}
              {healthData.version ? ` | v${healthData.version}` : ''}
            </p>
          )}
        />
      </Section>
      <Section title="Status">
        <button onClick={loadStatusData}>Refresh</button>
        <Out
          s={statusState}
          render={(statusData) => (
            <Table
              head={['key', 'value']}
              rows={[
                ['configuration', configurationLabel(statusData.configuration)],
                ['records', statusData.recordCount],
                ['raw size', bytes(statusData.rawSizeBytes)],
                ['stored size', bytes(statusData.storedSizeBytes)],
                ['compression ratio', statusData.compressionRatio],
                ['reserved temp RAM', bytes(statusData.reservedTemporaryBytes)],
                ['updated', statusData.updatedAt],
              ]}
            />
          )}
        />
      </Section>
    </>
  );
}