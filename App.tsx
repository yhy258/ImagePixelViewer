import React, { useState } from 'react';
import Sidebar from './components/Sidebar';
import SingleAnalysis from './components/SingleAnalysis';
import Comparison from './components/Comparison';
import { AppMode } from './types';

const App: React.FC = () => {
  const [mode, setMode] = useState<AppMode>(AppMode.SINGLE);

  return (
    <div className="flex min-h-screen bg-black">
      <Sidebar currentMode={mode} onModeChange={setMode} />
      
      <main className="flex-1 ml-64 p-8 overflow-y-auto">
        <div className="max-w-6xl mx-auto">
          {mode === AppMode.SINGLE ? (
            <SingleAnalysis />
          ) : (
            <Comparison />
          )}
        </div>
      </main>
    </div>
  );
};

export default App;