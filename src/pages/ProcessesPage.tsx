import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer';
import { ProcessToolbar } from '../components/processes/ProcessToolbar';
import { ProcessTable } from '../components/processes/ProcessTable';
import { ProcessInspector } from '../components/processes/ProcessInspector';
import { CreateProcessDialog } from '../components/processes/CreateProcessDialog';
import { ChangePriorityDialog } from '../components/processes/ChangePriorityDialog';
import { TerminateProcessDialog } from '../components/processes/TerminateProcessDialog';
import { processService } from '../services/processService';
import { useProcessDetails } from '../hooks/useProcessDetails';
import { useProcessesStream } from '../hooks/useProcessesStream';
import { Process, ProcessPagination, ProcessListQuery, SignalType } from '../../src/types/process';

export const ProcessesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  // Query parameters state
  const [query, setQuery] = useState<ProcessListQuery>(() => {
    const savedSort = typeof window !== 'undefined' ? localStorage.getItem('rpi_taskmgr_default_sort') : null;
    return {
      page: parseInt(searchParams.get('page') || '1', 10),
      limit: parseInt(searchParams.get('limit') || '50', 10),
      search: searchParams.get('search') || undefined,
      state: searchParams.get('state') || undefined,
      username: searchParams.get('username') || undefined,
      sortBy: (searchParams.get('sortBy') as any) || (savedSort as any) || 'cpu',
      order: (searchParams.get('order') as any) || 'desc',
    };
  });

  const [processes, setProcesses] = useState<Process[]>([]);
  const [pagination, setPagination] = useState<ProcessPagination | null>(null);
  const [activeUsers, setActiveUsers] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLiveStreamActive, setIsLiveStreamActive] = useState<boolean>(false);
  // When a process is freshly spawned, suppress the SSE override for a short
  // window so fetchProcesses() result isn't immediately overwritten by a stale snapshot.
  const [suppressSseUntil, setSuppressSseUntil] = useState<number>(0);

  // Inspector & Modal States
  const [inspectPid, setInspectPid] = useState<number | null>(() => {
    const pid = searchParams.get('inspect');
    return pid ? parseInt(pid, 10) : null;
  });
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [priorityProcess, setPriorityProcess] = useState<Process | null>(null);
  const [terminateProcess, setTerminateProcess] = useState<Process | null>(null);

  const {
    process: inspectedProcess,
    isLoading: isInspectLoading,
    error: inspectError,
    refresh: refreshInspector,
    pause: pauseProcess,
    resume: resumeProcess,
    actionLoading,
  } = useProcessDetails(inspectPid);

  // Live SSE stream (used when live stream is toggled on)
  const { processes: sseProcesses, pagination: ssePagination } = useProcessesStream({
    enabled: isLiveStreamActive && !query.search && !query.state && !query.username && query.page === 1,
  });

  // Fetch processes via REST
  const fetchProcesses = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await processService.listProcesses(query);
      setProcesses(data.processes);
      setPagination(data.pagination);
      if (data.users && Array.isArray(data.users)) {
        setActiveUsers(data.users);
      }
    } catch (err) {
      console.error('Failed to fetch processes:', err);
    } finally {
      setIsLoading(false);
    }
  }, [query]);

  // Sync with searchParams
  useEffect(() => {
    const params: Record<string, string> = {};
    if (query.page && query.page > 1) params.page = String(query.page);
    if (query.limit && query.limit !== 50) params.limit = String(query.limit);
    if (query.search) params.search = query.search;
    if (query.state) params.state = query.state;
    if (query.username) params.username = query.username;
    if (query.sortBy && query.sortBy !== 'cpu') params.sortBy = query.sortBy;
    if (query.order && query.order !== 'desc') params.order = query.order;
    if (inspectPid) params.inspect = String(inspectPid);

    setSearchParams(params, { replace: true });
  }, [query, inspectPid, setSearchParams]);

  // Initial and query-driven fetch
  useEffect(() => {
    fetchProcesses();
  }, [fetchProcesses]);

  // If live stream provides data and we are on page 1 without custom filters, update.
  // Skip if we just spawned a process (suppressSseUntil) to avoid overwriting fresh REST data.
  useEffect(() => {
    if (
      isLiveStreamActive &&
      sseProcesses.length > 0 &&
      query.page === 1 &&
      !query.search &&
      Date.now() > suppressSseUntil
    ) {
      setProcesses(sseProcesses);
      if (ssePagination) {
        setPagination(ssePagination);
      }
    }
  }, [isLiveStreamActive, sseProcesses, ssePagination, query.page, query.search, suppressSseUntil]);

  const handleQueryChange = (updated: Partial<ProcessListQuery>) => {
    setQuery((prev) => ({ ...prev, ...updated }));
  };

  const handlePageChange = (newPage: number) => {
    handleQueryChange({ page: newPage });
  };

  const handleSortChange = (field: any) => {
    if (query.sortBy === field) {
      handleQueryChange({ order: query.order === 'asc' ? 'desc' : 'asc' });
    } else {
      handleQueryChange({ sortBy: field, order: 'desc', page: 1 });
    }
  };

  // Derive unique users list from backend activeUsers metadata, augmented by current processes
  const availableUsers = useMemo(() => {
    const set = new Set<string>(activeUsers);
    processes.forEach((p) => {
      if (p.username) set.add(p.username);
    });
    return Array.from(set);
  }, [activeUsers, processes]);

  // Count processes with unknown state on the current page
  const unknownCount = useMemo(
    () => processes.filter((p) => p.state.toLowerCase() === 'unknown').length,
    [processes]
  );

  // Filter out Linux kernel threads if preference is enabled in Settings
  const hideKernelThreads = typeof window !== 'undefined' && localStorage.getItem('rpi_taskmgr_hide_kernel_threads') === 'true';
  const displayedProcesses = useMemo(() => {
    if (!hideKernelThreads) return processes;
    return processes.filter(
      (p) => !(p.ppid === 2 || (p.name.startsWith('[') && p.name.endsWith(']')))
    );
  }, [processes, hideKernelThreads]);

  // Process Actions Handlers
  const handlePause = async (pid: number) => {
    try {
      await processService.pauseProcess(pid);
      fetchProcesses();
      if (inspectPid === pid) refreshInspector();
    } catch (err: any) {
      alert(err.message || 'Pause failed');
    }
  };

  const handleResume = async (pid: number) => {
    try {
      await processService.resumeProcess(pid);
      fetchProcesses();
      if (inspectPid === pid) refreshInspector();
    } catch (err: any) {
      alert(err.message || 'Resume failed');
    }
  };

  return (
    <PageContainer
      title="Linux Process Manager"
      subtitle="Inspect, filter, schedule, and safely control host processes"
    >
      {/* Toolbar: Search, Filters, Live Stream, Create */}
      <ProcessToolbar
        query={query}
        onQueryChange={handleQueryChange}
        onRefresh={fetchProcesses}
        onCreateProcess={() => setIsCreateOpen(true)}
        isLoading={isLoading}
        availableUsers={availableUsers}
        isLiveStreamActive={isLiveStreamActive}
        onToggleLiveStream={() => setIsLiveStreamActive((prev) => !prev)}
        unknownCount={unknownCount}
      />

      {/* Main Process Table */}
      <ProcessTable
        processes={displayedProcesses}
        pagination={pagination}
        selectedPid={inspectPid}
        onSelectProcess={(proc) => setInspectPid(proc.pid)}
        onPageChange={handlePageChange}
        sortBy={query.sortBy}
        order={query.order}
        onSortChange={handleSortChange}
        onPause={handlePause}
        onResume={handleResume}
        onChangePriority={(proc) => setPriorityProcess(proc)}
        onTerminate={(proc) => {
          const needConfirm =
            typeof window !== 'undefined'
              ? localStorage.getItem('rpi_taskmgr_confirm_terminate') !== 'false'
              : true;
          if (needConfirm) {
            setTerminateProcess(proc);
          } else {
            processService.terminateProcess(proc.pid, 'SIGTERM').then(() => fetchProcesses());
          }
        }}
        isLoading={isLoading}
      />

      {/* Process Inspector Drawer */}
      {inspectPid !== null && (
        <ProcessInspector
          process={inspectedProcess}
          isLoading={isInspectLoading}
          error={inspectError}
          onClose={() => setInspectPid(null)}
          onRefresh={refreshInspector}
          onPause={async () => {
            await pauseProcess();
            fetchProcesses();
          }}
          onResume={async () => {
            await resumeProcess();
            fetchProcesses();
          }}
          onChangePriority={(proc) => setPriorityProcess(proc)}
          onTerminate={(proc) => {
            const needConfirm =
              typeof window !== 'undefined'
                ? localStorage.getItem('rpi_taskmgr_confirm_terminate') !== 'false'
                : true;
            if (needConfirm) {
              setTerminateProcess(proc);
            } else {
              processService.terminateProcess(proc.pid, 'SIGTERM').then(() => {
                fetchProcesses();
                setInspectPid(null);
              });
            }
          }}
          actionLoading={actionLoading}
        />
      )}

      {/* Create Process Modal */}
      <CreateProcessDialog
        isOpen={isCreateOpen}
        onSuccess={(result) => {
          // Suppress SSE override for 3 s so the freshly-spawned PID isn't
          // immediately wiped by a stale stream snapshot.
          setSuppressSseUntil(Date.now() + 3000);

          // First fetch: catches long-running processes that are already listed.
          fetchProcesses();

          // Second fetch after 1 s: catches processes whose /proc entry the OS
          // hadn't registered yet when the first fetch ran. The 300 ms backend
          // delay + ~700 ms network round-trip gives the kernel enough time.
          setTimeout(() => fetchProcesses(), 1000);

          if (result?.pid) {
            setInspectPid(result.pid);
          }
        }}
        onInspectProcess={(newPid) => {
          setInspectPid(newPid);
        }}
        onClose={() => setIsCreateOpen(false)}
      />

      {/* Change Priority Modal */}
      <ChangePriorityDialog
        isOpen={priorityProcess !== null}
        process={priorityProcess}
        onConfirm={async (newPriority) => {
          if (priorityProcess) {
            await processService.changePriority(priorityProcess.pid, newPriority);
            fetchProcesses();
            if (inspectPid === priorityProcess.pid) refreshInspector();
          }
        }}
        onClose={() => setPriorityProcess(null)}
      />

      {/* Terminate Process Modal */}
      <TerminateProcessDialog
        isOpen={terminateProcess !== null}
        process={terminateProcess}
        onConfirm={async (signal: SignalType) => {
          if (terminateProcess) {
            await processService.terminateProcess(terminateProcess.pid, signal);
            fetchProcesses();
            if (inspectPid === terminateProcess.pid) setInspectPid(null);
          }
        }}
        onClose={() => setTerminateProcess(null)}
      />
    </PageContainer>
  );
};
