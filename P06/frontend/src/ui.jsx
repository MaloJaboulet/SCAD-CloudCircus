import React, { useState } from 'react';
import RamLoader from './util/RamLoader.jsx';

export function useRun() {
  const [state, setState] = useState({});
  const run = async (operation) => {
    setState({ loading: true });
    try { setState({ data: await operation() }); } catch (error) { setState({ error: error.message }); }
  };
  return [state, run];
}

export function Out({ s: state, render }) {
  if (state.loading) return <RamLoader />;
  if (state.error) return <p className="err">ERROR {state.error}</p>;
  if (state.data === undefined) return null;
  if (state.data === null) return <p className="note">done</p>;
  return render ? render(state.data) : <pre>{JSON.stringify(state.data, null, 2)}</pre>;
}

export const Field = ({ label, children }) => (
  <label className="field"><span>{label}</span>{children}</label>
);

export const Section = ({ title, children }) => (
  <section><h2>{title}</h2>{children}</section>
);

export function Table({ head: headers, rows }) {
  return (
    <table>
      <thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
      <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{String(cell ?? '')}</td>)}</tr>)}</tbody>
    </table>
  );
}

export const Exec = ({ e: execution }) => execution ? (
  <p className="note">
    {execution.durationMs.toFixed(3)} ms · decompression: {String(execution.decompressionRequired)}
    {execution.strategy ? ` · ${execution.strategy}` : ''}
    {execution.peakTemporaryMemoryBytes != null ? ` · temp mem ${execution.peakTemporaryMemoryBytes} B` : ''}
  </p>
) : null;
