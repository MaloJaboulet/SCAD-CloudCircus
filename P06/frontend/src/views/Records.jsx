import { useEffect, useState } from 'react';
import { api, bytes } from '../api.js';
import { Exec, Field, Out, Section, useRun } from '../ui.jsx';

export function Records() {
  const [recordText, setRecordText] = useState('2026-11-01 INFO service started\n2026-11-01 ERROR out of memory');
  const [recordFile, setRecordFile] = useState(null);
  const [ingestState, runIngest] = useRun();
  const [fileIngestState, runFileIngest] = useRun();
  const [clearState, runClear] = useRun();
  const [totalState, runTotal] = useRun();

  const refreshTotal = () => runTotal(api.status);
  useEffect(() => {
    refreshTotal();
  }, []);

  const submitRecords = () => runIngest(async () => {
    const result = await api.ingest(recordText.split('\n').filter((record) => record.length));
    refreshTotal();
    return result;
  });
  const uploadRecordsFile = () => recordFile && runFileIngest(async () => {
    const result = await api.ingestFile(recordFile);
    refreshTotal();
    return result;
  });

  return (
    <>
      <Section title="Ingest records">
        <Field label="One record per line">
          <textarea rows={8} value={recordText} onChange={(event) => setRecordText(event.target.value)} />
        </Field>
        <button onClick={submitRecords}>Ingest</button>
        <Out
          s={ingestState}
          render={(ingestResult) => (
            <>
              <p>
                Current upload: {ingestResult.ingestedRecords} records | raw {bytes(ingestResult.ingestedRawBytes)} | stored {bytes(ingestResult.ingestedStoredBytes)}
              </p>
              <Exec e={ingestResult.execution} />
            </>
          )}
        />
      </Section>
      <Section title="Upload records file">
        <Field label="One record per line">
          <input
            type="file"
            accept=".txt,.log,text/plain"
            onChange={(event) => setRecordFile(event.target.files?.[0] ?? null)}
          />
        </Field>
        <button disabled={!recordFile} onClick={uploadRecordsFile}>Upload and ingest</button>
        <Out
          s={fileIngestState}
          render={(ingestResult) => (
            <>
              <p>
                Current upload: {ingestResult.ingestedRecords} records | raw {bytes(ingestResult.ingestedRawBytes)} | stored {bytes(ingestResult.ingestedStoredBytes)}
              </p>
              <Exec e={ingestResult.execution} />
            </>
          )}
        />
      </Section>
      <Section title="Total stored data">
        <Out
          s={totalState}
          render={(status) => (
            <p>
              {status.recordCount} records | raw {bytes(status.rawSizeBytes)} | stored {bytes(status.storedSizeBytes)}
            </p>
          )}
        />
      </Section>
      <Section title="Delete all records">
        <button onClick={() => window.confirm('Delete ALL stored records?') && runClear(async () => {
          await api.clear();
          refreshTotal();
          return null;
        })}>
          Delete all
        </button>
        <Out s={clearState} />
      </Section>
    </>
  );
}
