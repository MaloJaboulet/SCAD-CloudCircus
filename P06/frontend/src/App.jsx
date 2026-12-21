import React, { useState } from 'react';
import { Status, Records, Search, Configuration, Cost, Metrics } from './views.jsx';

const VIEWS_BY_TAB = { Status, Records, Search, Configuration, Cost, Metrics };

export default function App() {
  const [activeTab, setActiveTab] = useState('Status');
  const ActiveView = VIEWS_BY_TAB[activeTab];
  return (
    <main>
      <header>
        <h1>RAMageddon-Safe Analytics</h1>
        <nav>
          {Object.keys(VIEWS_BY_TAB).map((tabName) => (
            <button key={tabName} className={tabName === activeTab ? 'on' : ''} onClick={() => setActiveTab(tabName)}>{tabName}</button>
          ))}
        </nav>
      </header>
      <ActiveView key={activeTab} />
    </main>
  );
}
