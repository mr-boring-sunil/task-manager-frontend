import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { Topbar } from '../components/layout/Topbar';
import { ActivityPanel } from '../components/runs/ActivityPanel';
import { RunDetailsDrawer } from '../components/runs/RunDetailsDrawer';
import { useRuns } from '../context/RunsContext';

export const AppLayout: React.FC = () => {
  const { selectedRunId, closeRunDetails } = useRuns();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Sidebar Navigation */}
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Header */}
        <Topbar onToggleSidebar={() => setSidebarOpen((prev) => !prev)} />

        {/* Page Content Body */}
        <main className="flex-1 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
      <ActivityPanel />
      {selectedRunId && <RunDetailsDrawer runId={selectedRunId} onClose={closeRunDetails} />}
    </div>
  );
};
