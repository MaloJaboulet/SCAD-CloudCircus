import { useEffect, useState } from 'react';
import { api, bytes, configurationLabel } from '../api.js';
import { Exec, Field, Out, Section, Table, useRun } from '../ui.jsx';

export function Configuration() {
  const [currentConfigurationState, runCurrentConfiguration] = useRun();
  const [presetsState, runPresets] = useRun();
  const [algorithmsState, runAlgorithms] = useRun();
  const [reconfigurationState, runReconfiguration] = useRun();
  const [mode, setMode] = useState('');
  const [algorithm, setAlgorithm] = useState('');
  const [level, setLevel] = useState(null);
  const [technique, setTechnique] = useState('');

  const loadConfigurationData = () => {
    runCurrentConfiguration(api.getConfiguration);
    runPresets(api.configurations);
    runAlgorithms(api.algorithms);
  };
  useEffect(loadConfigurationData, []);

  const presets = Array.isArray(presetsState.data) ? presetsState.data : [];
  const algorithms = Array.isArray(algorithmsState.data) ? algorithmsState.data : [];
  const modes = [...new Set(presets.map(({ configuration }) => configuration?.mode).filter(Boolean))];
  const selectedMode = modes.includes(mode) ? mode : modes[0] ?? '';
  const techniques = [...new Set(
    presets
      .filter(({ configuration }) => configuration?.mode === selectedMode)
      .map(({ configuration }) => configuration?.searchable?.technique)
      .filter(Boolean),
  )];
  const selectedTechnique = techniques.includes(technique) ? technique : techniques[0] ?? '';
  const selectedAlgorithm = algorithms.find(({ name }) => name === algorithm) ?? algorithms[0];
  const selectedLevel = level ?? selectedAlgorithm?.defaultLevel ?? '';

  const applyConfiguration = async (configuration) => {
    await runReconfiguration(() => api.reconfigure(configuration));
    runCurrentConfiguration(api.getConfiguration);
  };
  const applyManualConfiguration = () => {
    const configuration = { mode: selectedMode };
    if (selectedMode === 'conventional') {
      configuration.conventional = {
        algorithm: selectedAlgorithm.name,
        level: Number(selectedLevel),
      };
    }
    if (selectedMode === 'searchable' || selectedMode === 'computable') {
      configuration.searchable = { technique: selectedTechnique };
    }
    applyConfiguration(configuration);
  };

  return (
    <>
      <Section title="Active configuration">
        <Out
          s={currentConfigurationState}
          render={(configuration) => <p>{configurationLabel(configuration)}</p>}
        />
      </Section>
      <Section title="Presets">
        <Out
          s={presetsState}
          render={(presetList) => {
            if (!Array.isArray(presetList)) {
              return <p className="err">ERROR Invalid presets response: expected an array</p>;
            }
            return (
              <table>
                <thead>
                  <tr><th>label</th><th>substring</th><th>regex</th><th>decompress</th><th /></tr>
                </thead>
                <tbody>
                  {presetList.map((preset) => (
                    <tr key={preset.label}>
                      <td>{preset.label}</td>
                      <td>{preset.supportsSubstringSearch ? 'yes' : 'no'}</td>
                      <td>{preset.supportsRegexSearch ? 'yes' : 'no'}</td>
                      <td>{preset.requiresDecompressionForSearch ? 'yes' : 'no'}</td>
                      <td><button onClick={() => applyConfiguration(preset.configuration)}>Apply</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            );
          }}
        />
      </Section>
      <Section title="Algorithms">
        <Out
          s={algorithmsState}
          render={(algorithmList) => {
            if (!Array.isArray(algorithmList)) {
              return <p className="err">ERROR Invalid algorithms response: expected an array</p>;
            }
            return (
              <Table
                head={['name', 'min', 'max', 'default']}
                rows={algorithmList.map((algorithmInfo) => [
                  algorithmInfo.name,
                  algorithmInfo.minLevel,
                  algorithmInfo.maxLevel,
                  algorithmInfo.defaultLevel,
                ])}
              />
            );
          }}
        />
      </Section>
      <Section title="Custom configuration">
        <Field label="Mode">
          <select value={selectedMode} onChange={(event) => setMode(event.target.value)} disabled={!modes.length}>
            {modes.map((modeOption) => (
              <option key={modeOption} value={modeOption}>{modeOption}</option>
            ))}
          </select>
        </Field>
        {selectedMode === 'conventional' && (
          <>
            <Field label="Algorithm">
              <select
                value={selectedAlgorithm?.name ?? ''}
                onChange={(event) => {
                  setAlgorithm(event.target.value);
                  setLevel(null);
                }}
                disabled={!algorithms.length}
              >
                {algorithms.map((algorithmInfo) => (
                  <option key={algorithmInfo.name} value={algorithmInfo.name}>{algorithmInfo.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Level">
              <input
                type="number"
                min={selectedAlgorithm?.minLevel}
                max={selectedAlgorithm?.maxLevel}
                value={selectedLevel}
                disabled={!selectedAlgorithm}
                onChange={(event) => {
                  const value = event.target.value;
                  setLevel(value === ''
                    ? ''
                    : Math.max(selectedAlgorithm.minLevel, Math.min(Number(value), selectedAlgorithm.maxLevel)));
                }}
              />
            </Field>
          </>
        )}
        {(selectedMode === 'searchable' || selectedMode === 'computable') && (
          <Field label="Technique">
            <select
              value={selectedTechnique}
              onChange={(event) => setTechnique(event.target.value)}
              disabled={!techniques.length}
            >
              {techniques.map((techniqueOption) => (
                <option key={techniqueOption} value={techniqueOption}>{techniqueOption}</option>
              ))}
            </select>
          </Field>
        )}
        <button
          disabled={
            !selectedMode
            || (selectedMode === 'conventional' && !selectedAlgorithm)
            || ((selectedMode === 'searchable' || selectedMode === 'computable') && !selectedTechnique)
          }
          onClick={applyManualConfiguration}
        >
          Apply (re-encodes all data)
        </button>
        <Out
          s={reconfigurationState}
          render={(reconfigurationResult) => (
            <>
              <p>
                {configurationLabel(reconfigurationResult.status.configuration)} · stored {bytes(reconfigurationResult.status.storedSizeBytes)} · ratio {reconfigurationResult.status.compressionRatio}
              </p>
              <Exec e={reconfigurationResult.execution} />
            </>
          )}
        />
      </Section>
    </>
  );
}