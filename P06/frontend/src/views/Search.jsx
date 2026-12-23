import { useState } from 'react';
import { api } from '../api.js';
import { Exec, Field, Out, Section, Table, useRun } from '../ui.jsx';

export function Search() {
  const [searchForm, setSearchForm] = useState({
    pattern: '',
    patternType: 'substring',
    caseSensitive: true,
    limit: 100,
  });
  const [searchState, runSearch] = useRun();
  const [countState, runCount] = useRun();

  const updateSearchField = (fieldName) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setSearchForm({ ...searchForm, [fieldName]: value });
  };
  const createSearchQuery = () => ({
    pattern: searchForm.pattern,
    patternType: searchForm.patternType,
    caseSensitive: searchForm.caseSensitive,
  });

  return (
    <>
      <Section title="Search / count">
        <Field label="Pattern">
          <input value={searchForm.pattern} onChange={updateSearchField('pattern')} />
        </Field>
        <Field label="Type">
          <select value={searchForm.patternType} onChange={updateSearchField('patternType')}>
            <option>substring</option>
            <option>regex</option>
          </select>
        </Field>
        <Field label="Case sensitive">
          <input
            type="checkbox"
            checked={searchForm.caseSensitive}
            onChange={updateSearchField('caseSensitive')}
          />
        </Field>
        <Field label="Limit (1–10000)">
          <input
            type="number"
            min="1"
            max="10000"
            value={searchForm.limit}
            onChange={updateSearchField('limit')}
          />
        </Field>
        <div className="row">
          <button
            disabled={!searchForm.pattern}
            onClick={() => runSearch(() => api.search({ ...createSearchQuery(), limit: Number(searchForm.limit) }))}
          >
            Search
          </button>
          <button
            disabled={!searchForm.pattern}
            onClick={() => runCount(() => api.count(createSearchQuery()))}
          >
            Count
          </button>
        </div>
      </Section>
      <Out
        s={countState}
        render={(countResult) => (
          <>
            <p>{countResult.matchCount} matches</p>
            <Exec e={countResult.execution} />
          </>
        )}
      />
      <Out
        s={searchState}
        render={(searchResult) => (
          <>
            <p>
              {searchResult.matchCount} matches{searchResult.truncated ? ' (truncated)' : ''}
            </p>
            <Exec e={searchResult.execution} />
            <Table
              head={['record', 'offset', 'snippet']}
              rows={searchResult.matches.map((match) => [match.recordId, match.offset, match.snippet])}
            />
          </>
        )}
      />
    </>
  );
}