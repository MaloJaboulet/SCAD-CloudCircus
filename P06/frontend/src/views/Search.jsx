import { useState } from 'react';
import { api } from '../api.js';
import { Exec, Field, Out, Section, useRun } from '../ui.jsx';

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
            <div className="search-results">
              {searchResult.matches.length === 0 ? (
                <p className="search-empty">No matching records.</p>
              ) : searchResult.matches.map((match) => (
                <article className="search-result" key={`${match.recordId}:${match.offset}`}>
                  <div className="search-result-meta">
                    <span>Record {match.recordId}</span>
                    <span>Character offset {match.offset}</span>
                  </div>
                  <p className="search-result-snippet">
                    <code>{renderSnippet(match, searchResult)}</code>
                  </p>
                </article>
              ))}
            </div>
          </>
        )}
      />
    </>
  );
}

function renderSnippet(match, searchResult) {
  const snippet = match.snippet ?? '';
  if (!snippet) {
    return (
      <>
        Pattern <mark className="search-highlight">{searchResult.pattern}</mark>
        <span> · text excerpt unavailable in the search response</span>
      </>
    );
  }

  const snippetOffset = match.snippetOffset ?? 0;
  const hasLeadingEllipsis = snippetOffset > 0 && snippet.startsWith('…');
  const text = hasLeadingEllipsis ? snippet.slice(1) : snippet;
  const matchStart = Math.max(0, match.offset - snippetOffset);
  const expectedMatchLength = match.matchLength ?? (searchResult.patternType === 'substring' ? searchResult.pattern.length : 0);
  const matchLength = Math.max(0, Math.min(expectedMatchLength, text.length - matchStart));
  return (
    <>
      {hasLeadingEllipsis && '…'}
      {text.slice(0, matchStart)}
      {matchLength > 0 && <mark className="search-highlight">{text.slice(matchStart, matchStart + matchLength)}</mark>}
      {text.slice(matchStart + matchLength)}
    </>
  );
}
