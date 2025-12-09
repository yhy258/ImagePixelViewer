import React from 'react';
import { AppMode } from '../types';
import { LayoutDashboard, GitCompare, Aperture } from 'lucide-react';

interface SidebarProps {
  currentMode: AppMode;
  onModeChange: (mode: AppMode) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ currentMode, onModeChange }) => {
  return (
    <aside className="w-64 bg-zinc-900 border-r border-zinc-800 flex-shrink-0 flex flex-col h-screen fixed left-0 top-0">
      <div className="p-6 flex items-center gap-3 border-b border-zinc-800">
        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-900/20">
          <Aperture className="text-white w-5 h-5" />
        </div>
        <h1 className="text-lg font-bold tracking-tight text-white">ImagePixelViewer</h1>
      </div>

      <nav className="p-4 space-y-2 flex-1">
        <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-4 px-2">Operation Mode</div>
        
        <button
          onClick={() => onModeChange(AppMode.SINGLE)}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
            currentMode === AppMode.SINGLE
              ? "bg-blue-600/10 text-blue-400 border border-blue-600/20"
              : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          }`}
        >
          <LayoutDashboard size={18} />
          Single Analysis
        </button>

        <button
          onClick={() => onModeChange(AppMode.COMPARISON)}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
            currentMode === AppMode.COMPARISON
              ? "bg-blue-600/10 text-blue-400 border border-blue-600/20"
              : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          }`}
        >
          <GitCompare size={18} />
          Image Comparison
        </button>
      </nav>

      <div className="p-4 border-t border-zinc-800">
        <div className="bg-zinc-800/50 rounded-lg p-3 border border-zinc-700/50">
          <h4 className="text-xs font-semibold text-zinc-300 mb-1">Local Processing</h4>
          <p className="text-[10px] text-zinc-500 leading-relaxed">
            All analysis happens locally on your device. No images are uploaded to any server.
          </p>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;