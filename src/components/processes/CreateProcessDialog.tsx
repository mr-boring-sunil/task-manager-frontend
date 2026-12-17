import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Plus,
  Trash2,
  X,
  Terminal,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FolderOpen,
  Cpu,
} from 'lucide-react';
import { runService } from '../../services/runService';
import { bluetoothService } from '../../services/bluetoothService';
import { SpawnedProcessResult } from '../../types/process';
import { ReceivedBluetoothFile } from '../../types/bluetooth';
import {
  RegisteredExecutable,
  RunPolicyId,
  RunPolicyInfo,
  SchedulerReadiness,
  ScriptRun,
} from '../../types/runs';

interface InboxScriptOption {
  filePath: string;
  name: string;
  transferId: string | null;
  deviceName?: string | null;
}

interface CreateProcessDialogProps {
  isOpen: boolean;
  onSuccess?: (result: SpawnedProcessResult) => void;
  onClose: () => void;
  onInspectProcess?: (pid: number) => void;
  initialFilePath?: string;
  initialTransferId?: string | null;
  onRunCreated?: (run: ScriptRun) => void;
  onInspectRun?: (runId: string) => void;
}

const FALLBACK_EXECUTABLES: RegisteredExecutable[] = [
  { id: 'python3', label: 'python3', path: '/usr/bin/python3', supportsWorkingDirectory: true, supportsEnv: true },
  { id: 'node', label: 'node', path: '/usr/bin/node', supportsWorkingDirectory: true, supportsEnv: true },
  { id: 'bash', label: 'bash', path: '/bin/bash', supportsWorkingDirectory: true, supportsEnv: true },
  { id: 'sh', label: 'sh', path: '/bin/sh', supportsWorkingDirectory: true, supportsEnv: true },
  { id: 'ping', label: 'ping', path: '/bin/ping', supportsWorkingDirectory: true, supportsEnv: true },
  { id: 'sleep', label: 'sleep', path: '/bin/sleep', supportsWorkingDirectory: true, supportsEnv: true },
  { id: 'uptime', label: 'uptime', path: '/usr/bin/uptime', supportsWorkingDirectory: true, supportsEnv: true },
  { id: 'ls', label: 'ls', path: '/bin/ls', supportsWorkingDirectory: true, supportsEnv: true },
];

const DEFAULT_POLICIES: RunPolicyInfo[] = [
  {
    id: 'linux-default',
    label: 'Linux Default',
    origin: 'kernel',
    originLabel: 'Kernel (SCHED_OTHER)',
    description: 'Normal Linux kernel fair scheduler (SCHED_OTHER).',
    available: true,
    unavailableReason: null,
  },
  {
    id: 'fifo',
    label: 'FIFO',
    origin: 'project-built',
    originLabel: 'Project-built Policy',
    description: 'Arrival-order FIFO with 20 ms cross-policy reevaluation.',
    available: false,
    unavailableReason: 'Checking scheduler readiness...',
  },
  {
    id: 'sjf',
    label: 'SJF',
    origin: 'project-built',
    originLabel: 'Project-built Policy',
    description: 'Shortest estimated CPU burst (10 ms init, EWMA, 250 ms aging).',
    available: false,
    unavailableReason: 'Checking scheduler readiness...',
  },
  {
    id: 'rr',
    label: 'Round Robin',
    origin: 'project-built',
    originLabel: 'Project-built Policy',
    description: '5 ms time slice rotation.',
    available: false,
    unavailableReason: 'Checking scheduler readiness...',
  },
  {
    id: 'idle',
    label: 'Idle',
    origin: 'project-built',
    originLabel: 'Project-built Policy',
    description: 'Dispatches only when an eligible CPU would otherwise be idle.',
    available: false,
    unavailableReason: 'Checking scheduler readiness...',
  },
];

type InboxStatus = 'idle' | 'loading' | 'loaded' | 'error';

export const CreateProcessDialog: React.FC<CreateProcessDialogProps> = ({
  isOpen,
  onSuccess,
  onClose,
  initialFilePath = '',
  initialTransferId = null,
  onRunCreated,
  onInspectRun,
}) => {
  const [selectedTarget, setSelectedTarget] = useState<string>(
    initialFilePath ? `script:${initialFilePath}` : 'exec:python3'
  );
  const [selectedTransferId, setSelectedTransferId] = useState<string | null>(initialTransferId);

  const [inboxScripts, setInboxScripts] = useState<InboxScriptOption[]>([]);
  const [inboxStatus, setInboxStatus] = useState<InboxStatus>('idle');
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [inboxRetryAfter, setInboxRetryAfter] = useState<number | null>(null);

  const [policy, setPolicy] = useState<RunPolicyId>('linux-default');
  const [readiness, setReadiness] = useState<SchedulerReadiness | null>(null);
  const [readinessLoading, setReadinessLoading] = useState<boolean>(false);
  const [readinessError, setReadinessError] = useState<string | null>(null);

  const [args, setArgs] = useState<string[]>([]);
  const [newArg, setNewArg] = useState<string>('');
  const [workingDir, setWorkingDir] = useState<string>('');
  const [envPairs, setEnvPairs] = useState<{ key: string; value: string }[]>([]);
  const [envKey, setEnvKey] = useState<string>('');
  const [envVal, setEnvVal] = useState<string>('');

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [createdRun, setCreatedRun] = useState<ScriptRun | null>(null);

  const wasOpenRef = useRef<boolean>(false);
  const inFlightReadinessRef = useRef<Promise<void> | null>(null);
  const inFlightInboxRef = useRef<Promise<void> | null>(null);

  const loadReadiness = useCallback(() => {
    if (typeof runService.getSchedulerStatus !== 'function') return Promise.resolve();
    if (inFlightReadinessRef.current) return inFlightReadinessRef.current;

    setReadinessLoading(true);
    setReadinessError(null);

    const p = runService
      .getSchedulerStatus()
      .then((status) => {
        setReadiness(status);
        if (status && !status.schedExtAvailable) {
          setPolicy('linux-default');
        }
      })
      .catch((err: any) => {
        setReadiness(null);
        setPolicy('linux-default');
        setReadinessError(err?.message || 'Failed to check scheduler readiness.');
      })
      .finally(() => {
        setReadinessLoading(false);
        inFlightReadinessRef.current = null;
      });

    inFlightReadinessRef.current = p;
    return p;
  }, []);

  const loadInboxScripts = useCallback(() => {
    if (typeof bluetoothService.getReceivedFiles !== 'function') {
      setInboxStatus('loaded');
      setInboxScripts([]);
      return Promise.resolve();
    }
    if (inFlightInboxRef.current) return inFlightInboxRef.current;

    setInboxStatus('loading');
    setInboxError(null);
    setInboxRetryAfter(null);

    const p = bluetoothService
      .getReceivedFiles()
      .then((receivedFiles: ReceivedBluetoothFile[]) => {
        const byPath = new Map<string, InboxScriptOption>();
        (Array.isArray(receivedFiles) ? receivedFiles : [])
          .filter(
            (f) =>
              (f.eligibleForRun ?? /\.(py|sh)$/i.test(f.name)) &&
              (!f.transferStatus || f.transferStatus === 'completed')
          )
          .forEach((f) => {
            byPath.set(f.path, {
              filePath: f.path,
              name: f.name,
              transferId: f.transferId || null,
              deviceName: f.deviceName || f.deviceMac || null,
            });
          });

        const options = Array.from(byPath.values());
        setInboxScripts(options);
        setInboxStatus('loaded');

        setSelectedTarget((curr) => {
          if (curr.startsWith('script:')) {
            const currPath = curr.slice('script:'.length);
            const matched = byPath.get(currPath);
            if (matched?.transferId) {
              setSelectedTransferId((prev) => prev || matched.transferId);
            }
          }
          return curr;
        });
      })
      .catch((err: any) => {
        const retrySec =
          typeof err?.details?.retryAfterSeconds === 'number'
            ? err.details.retryAfterSeconds
            : null;
        setInboxRetryAfter(retrySec);
        if (err?.statusCode === 429 || err?.code === 'RATE_LIMIT_EXCEEDED') {
          setInboxError(
            retrySec
              ? `Rate limited by server. Retry in ${retrySec}s via Refresh.`
              : 'Rate limited by server. Click Refresh to retry later.'
          );
        } else {
          setInboxError(err?.message || 'Failed to load Bluetooth inbox scripts.');
        }
        setInboxStatus('error');
      })
      .finally(() => {
        inFlightInboxRef.current = null;
      });

    inFlightInboxRef.current = p;
    return p;
  }, []);

  // Load launch options once when transitioning closed -> open
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      setSelectedTarget(initialFilePath ? `script:${initialFilePath}` : 'exec:python3');
      setSelectedTransferId(initialTransferId || null);
      setPolicy('linux-default');
      setArgs([]);
      setNewArg('');
      setWorkingDir('');
      setEnvPairs([]);
      setEnvKey('');
      setEnvVal('');
      setError(null);
      setCreatedRun(null);
      setInboxScripts([]);
      setInboxStatus('idle');
      setInboxError(null);
      setInboxRetryAfter(null);
      setReadiness(null);
      setReadinessError(null);

      loadReadiness();
      loadInboxScripts();
    } else if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
    }
  }, [isOpen, initialFilePath, initialTransferId, loadReadiness, loadInboxScripts]);

  if (!isOpen) return null;

  const executables: RegisteredExecutable[] =
    readiness?.executables && readiness.executables.length > 0
      ? readiness.executables
      : FALLBACK_EXECUTABLES;

  const isScriptSelected = selectedTarget.startsWith('script:');
  const selectedScriptPath = isScriptSelected ? selectedTarget.slice('script:'.length) : '';
  const selectedExecId = !isScriptSelected ? selectedTarget.slice('exec:'.length) : '';
  const selectedExec = !isScriptSelected
    ? executables.find((e) => e.id === selectedExecId) || executables[0]
    : null;

  const matchedInboxScript = isScriptSelected
    ? inboxScripts.find((s) => s.filePath === selectedScriptPath) || {
        filePath: selectedScriptPath,
        name: selectedScriptPath.split(/[/\\]/).pop() || selectedScriptPath,
        transferId: selectedTransferId,
      }
    : null;

  const scriptOptionsForSelect: InboxScriptOption[] =
    isScriptSelected &&
    selectedScriptPath &&
    !inboxScripts.some((s) => s.filePath === selectedScriptPath)
      ? [
          {
            filePath: selectedScriptPath,
            name: selectedScriptPath.split(/[/\\]/).pop() || selectedScriptPath,
            transferId: selectedTransferId,
          },
          ...inboxScripts,
        ]
      : inboxScripts;

  const basePolicies: RunPolicyInfo[] = readiness?.policies || DEFAULT_POLICIES;
  const launchBlocked = Boolean(readinessError) || readiness?.launchAvailable === false;
  const policies: RunPolicyInfo[] = basePolicies.map((p) => {
    if (p.id === 'linux-default') {
      return {
        ...p,
        available: !launchBlocked,
        unavailableReason: readinessError || readiness?.launchUnavailableReason || null,
      };
    }
    if (readinessLoading) {
      return { ...p, available: false, unavailableReason: 'Checking scheduler readiness...' };
    }
    if (readinessError || !readiness) {
      return {
        ...p,
        available: false,
        unavailableReason: readinessError || 'Scheduler readiness check has not completed.',
      };
    }
    return p;
  });

  const activePolicyInfo = policies.find((p) => p.id === policy) || policies[0];
  const consolidatedUnavailableReason = readinessError
    ? `Scheduler readiness check failed: ${readinessError}`
    : readiness?.launchAvailable === false
    ? readiness.launchUnavailableReason || 'The run supervisor is unavailable.'
    : !readinessLoading && readiness && !readiness.schedExtAvailable
    ? readiness.reason || 'Custom sched_ext policies are currently unavailable on this host.'
    : null;

  const showExecutionOptions =
    !isScriptSelected && (selectedExec?.supportsWorkingDirectory || selectedExec?.supportsEnv);

  const selectedSummaryTarget = isScriptSelected
    ? matchedInboxScript?.name || 'script'
    : selectedExec?.label || 'executable';

  const handleSelectTarget = (value: string) => {
    setSelectedTarget(value);
    setError(null);
    if (value.startsWith('script:')) {
      const p = value.slice('script:'.length);
      const match = inboxScripts.find((s) => s.filePath === p);
      setSelectedTransferId(match?.transferId || null);
    } else {
      setSelectedTransferId(null);
    }
  };

  const handleAddArg = () => {
    if (newArg.trim()) {
      setArgs((prev) => [...prev, newArg.trim()]);
      setNewArg('');
    }
  };

  const handleRemoveArg = (index: number) => {
    setArgs((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddEnv = () => {
    if (envKey.trim() && envVal.trim()) {
      setEnvPairs((prev) => [...prev, { key: envKey.trim(), value: envVal.trim() }]);
      setEnvKey('');
      setEnvVal('');
    }
  };

  const handleRemoveEnv = (index: number) => {
    setEnvPairs((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const pendingArgument = newArg.trim();
      const launchArguments = pendingArgument ? [...args, pendingArgument] : args;
      let run: ScriptRun;
      if (isScriptSelected) {
        if (!selectedScriptPath) {
          setError('Select a script file to launch.');
          setIsLoading(false);
          return;
        }
        run = await runService.createRun({
          filePath: selectedScriptPath,
          transferId: selectedTransferId || undefined,
          arguments: launchArguments,
          policy,
        });
      } else {
        if (!selectedExec) {
          setError('Select a server-registered executable.');
          setIsLoading(false);
          return;
        }
        if (selectedExec.id === 'sleep' && launchArguments.length === 0) {
          setError('Sleep requires a duration. Enter a value such as 5 or 0.5s.');
          return;
        }
        const envObj: Record<string, string> = {};
        envPairs.forEach((p) => {
          if (p.key) envObj[p.key] = p.value;
        });
        run = await runService.createRun({
          executableId: selectedExec.id,
          arguments: launchArguments,
          policy,
          workingDirectory:
            selectedExec.supportsWorkingDirectory && workingDir.trim()
              ? workingDir.trim()
              : undefined,
          env:
            selectedExec.supportsEnv && Object.keys(envObj).length > 0 ? envObj : undefined,
        });
      }

      if (onRunCreated) onRunCreated(run);
      if (onSuccess && run.pid) {
        onSuccess({
          pid: run.pid,
          name: run.sourceFilename,
          command: [run.sourcePath, ...run.arguments].join(' '),
          status: run.state.toLowerCase(),
          startTime: run.startedAt || run.createdAt,
        });
      }

      if (run.state === 'Failed') {
        setError(run.failureReason || 'Run failed to start.');
        return;
      }
      setCreatedRun(run);
    } catch (err: any) {
      if (onRunCreated) onRunCreated({} as ScriptRun);
      setError(err?.message || 'Failed to launch run.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetAndClose = () => {
    setCreatedRun(null);
    setError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[9996] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create Process"
        className="w-full max-w-3xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
      >
        {/* Pinned Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800/90 bg-slate-950/50 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center shrink-0">
              <Terminal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-100 leading-tight">
                Create Process
              </h2>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                Launch an executable or Bluetooth script under a chosen scheduling policy
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetAndClose}
            disabled={isLoading}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition shrink-0"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {createdRun ? (
          <>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-emerald-200">Run Launched</h3>
                  <p className="text-xs text-emerald-300/90 mt-0.5">
                    Tracked in the bottom-right Runs activity panel.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase">Run ID</span>
                  <span className="text-indigo-300 font-bold break-all">{createdRun.id}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase">State</span>
                  <span className="text-emerald-400 font-semibold">{createdRun.state}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase">Target</span>
                  <span className="text-slate-200 break-all">{createdRun.sourceFilename}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase">Policy</span>
                  <span className="text-slate-200">
                    {createdRun.policy} (
                    {createdRun.policyOrigin === 'project-built' ? 'Project-built' : 'Kernel'})
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-3.5 border-t border-slate-800/90 bg-slate-950/60 shrink-0">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition"
              >
                Close
              </button>
              {onInspectRun && (
                <button
                  type="button"
                  onClick={() => {
                    const id = createdRun.id;
                    handleResetAndClose();
                    onInspectRun(id);
                  }}
                  className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition shadow-sm"
                >
                  Inspect Run Details
                </button>
              )}
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Column: Target, Arguments & Execution Options */}
                <div className="lg:col-span-6 space-y-4">
                  {/* Run Target Section */}
                  <div className="p-4 rounded-xl bg-slate-950/45 border border-slate-800/90 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="unified-run-target-select"
                          className="text-xs font-semibold text-slate-200"
                        >
                          Run <span className="text-rose-400">*</span>
                        </label>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono border ${
                            isScriptSelected
                              ? 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                              : 'bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          {isScriptSelected ? 'Received Script' : 'Executable'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={loadInboxScripts}
                        disabled={inboxStatus === 'loading' || isLoading}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-[10px] font-mono text-indigo-300 hover:text-indigo-200 border border-slate-700/80 transition disabled:opacity-50"
                        title="Refresh Bluetooth inbox scripts"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${inboxStatus === 'loading' ? 'animate-spin' : ''}`}
                        />
                        <span>Refresh</span>
                      </button>
                    </div>

                    <select
                      id="unified-run-target-select"
                      aria-label="Run"
                      value={selectedTarget}
                      onChange={(e) => handleSelectTarget(e.target.value)}
                      disabled={isLoading}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 focus:outline-none focus:border-indigo-500 transition"
                    >
                      <optgroup label="Executables">
                        {executables.map((ex) => (
                          <option key={ex.id} value={`exec:${ex.id}`}>
                            {ex.label} ({ex.path})
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Received scripts">
                        {scriptOptionsForSelect.map((s) => (
                          <option key={s.filePath} value={`script:${s.filePath}`}>
                            {s.name}
                            {s.deviceName ? ` — from ${s.deviceName}` : ''}
                          </option>
                        ))}
                      </optgroup>
                    </select>

                    {/* Target Path Metadata */}
                    {isScriptSelected && matchedInboxScript ? (
                      <div className="px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] font-mono space-y-1">
                        <div className="text-slate-400">
                          Pi path:{' '}
                          <span className="text-slate-100 break-all">
                            {matchedInboxScript.filePath}
                          </span>
                        </div>
                        {selectedTransferId && (
                          <div className="text-slate-500">
                            Transfer ID:{' '}
                            <span className="text-indigo-300">{selectedTransferId}</span>
                          </div>
                        )}
                      </div>
                    ) : selectedExec ? (
                      <div className="px-3 py-2 rounded-lg bg-slate-900/70 border border-slate-800/80 text-[11px] font-mono text-slate-400">
                        Configured path:{' '}
                        <span className="text-slate-200 break-all">{selectedExec.path}</span>
                      </div>
                    ) : null}

                    {/* Inbox feedback (loaded empty vs error; zero automatic retry loops) */}
                    {inboxStatus === 'loaded' && inboxScripts.length === 0 && (
                      <p className="text-[11px] font-mono text-slate-400 leading-snug">
                        No eligible completed .py or .sh scripts in the Bluetooth inbox.
                      </p>
                    )}

                    {inboxStatus === 'error' && (
                      <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] flex items-center justify-between gap-2">
                        <span className="leading-snug">
                          {inboxError}
                          {inboxRetryAfter ? ` (retry after ${inboxRetryAfter}s)` : ''} Executables
                          remain available.
                        </span>
                        <button
                          type="button"
                          onClick={loadInboxScripts}
                          className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-mono text-[10px] border border-amber-500/40 shrink-0"
                        >
                          Refresh
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Shared Ordered Arguments */}
                  <div className="p-4 rounded-xl bg-slate-950/45 border border-slate-800/90 space-y-2.5">
                    <label className="block text-xs font-semibold text-slate-200">
                      Arguments <span className="font-normal text-slate-400">(Ordered array)</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newArg}
                        onChange={(e) => setNewArg(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddArg();
                          }
                        }}
                        placeholder={selectedExec?.id === 'sleep' ? 'Duration, e.g. 5 or 0.5s' : 'e.g. -m or --interval'}
                        disabled={isLoading}
                        className="flex-1 min-w-0 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={handleAddArg}
                        disabled={!newArg.trim() || isLoading}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-medium transition flex items-center gap-1 border border-slate-700 disabled:opacity-40 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>

                    {args.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {args.map((a, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/90 text-[11px] font-mono text-slate-200 border border-slate-700/80"
                          >
                            <span className="text-slate-500 select-none">[{idx}]</span>
                            <span className="break-all">{a}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveArg(idx)}
                              className="text-slate-400 hover:text-rose-400"
                              aria-label="Remove argument"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Executable-only Execution Options */}
                  {showExecutionOptions && (
                    <div className="p-4 rounded-xl bg-slate-950/45 border border-slate-800/90 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                        <FolderOpen className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Execution Options</span>
                      </div>

                      {selectedExec?.supportsWorkingDirectory && (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-300 mb-1">
                            Working Directory (Optional)
                          </label>
                          <input
                            type="text"
                            value={workingDir}
                            onChange={(e) => setWorkingDir(e.target.value)}
                            placeholder="/home/pi or /tmp"
                            disabled={isLoading}
                            className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                          />
                          <p className="text-[10px] text-slate-500 mt-1">
                            Allowed paths: /home/pi, /tmp, /opt/task-manager
                          </p>
                        </div>
                      )}

                      {selectedExec?.supportsEnv && (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-300 mb-1">
                            Environment Variables (Optional)
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={envKey}
                              onChange={(e) => setEnvKey(e.target.value)}
                              placeholder="KEY (e.g. PORT)"
                              disabled={isLoading}
                              className="w-28 sm:w-32 px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                            />
                            <input
                              type="text"
                              value={envVal}
                              onChange={(e) => setEnvVal(e.target.value)}
                              placeholder="VALUE (e.g. 8080)"
                              disabled={isLoading}
                              className="flex-1 min-w-0 px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={handleAddEnv}
                              disabled={!envKey.trim() || !envVal.trim() || isLoading}
                              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-medium transition flex items-center gap-1 border border-slate-700 disabled:opacity-40 shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add
                            </button>
                          </div>

                          {envPairs.length > 0 && (
                            <div className="mt-2 space-y-1 p-2 bg-slate-900/90 rounded-xl border border-slate-800">
                              {envPairs.map((p, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center justify-between text-[11px] font-mono text-slate-300 px-2 py-1 rounded bg-slate-800/60"
                                >
                                  <span className="truncate">
                                    <span className="text-indigo-300 font-semibold">{p.key}</span>=
                                    <span>{p.value}</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveEnv(idx)}
                                    className="text-slate-500 hover:text-rose-400 shrink-0 ml-2"
                                    aria-label="Remove environment variable"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Right Column: Scheduling Policy */}
                <div className="lg:col-span-6 p-4 rounded-xl bg-slate-950/45 border border-slate-800/90 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                      <label className="text-xs font-semibold text-slate-200">
                        Scheduling Policy
                      </label>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono border ${
                        readinessLoading
                          ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30'
                          : readiness?.schedExtAvailable
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {readinessLoading
                        ? 'Checking readiness...'
                        : readiness?.schedExtAvailable
                        ? 'sched_ext Ready'
                        : 'Linux Default Only'}
                    </span>
                  </div>

                  {/* Single Consolidated Readiness Notice (eliminates 4x repeated warnings) */}
                  {consolidatedUnavailableReason && (
                    <div
                      id="scheduling-readiness-note"
                      className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] flex items-center justify-between gap-2"
                    >
                      <span className="leading-snug">{consolidatedUnavailableReason}</span>
                      {launchBlocked && (
                        <button
                          type="button"
                          onClick={loadReadiness}
                          className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-mono text-[10px] border border-amber-500/40 shrink-0"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  )}

                  <div className="space-y-2">
                    {policies.map((p) => {
                      const disabled = !p.available || isLoading;
                      const selected = policy === p.id;
                      return (
                        <label
                          key={p.id}
                          title={!p.available && p.unavailableReason ? p.unavailableReason : undefined}
                          className={`flex items-start gap-2.5 px-3 py-2.5 rounded-xl border text-xs transition ${
                            disabled
                              ? 'bg-slate-900/40 border-slate-800/80 opacity-60 cursor-not-allowed'
                              : selected
                              ? 'bg-indigo-500/10 border-indigo-500/70 cursor-pointer shadow-sm'
                              : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 cursor-pointer'
                          }`}
                        >
                          <input
                            type="radio"
                            name="scheduling-policy"
                            value={p.id}
                            checked={selected}
                            disabled={disabled}
                            aria-describedby={
                              !p.available && consolidatedUnavailableReason
                                ? 'scheduling-readiness-note'
                                : undefined
                            }
                            onChange={() => setPolicy(p.id)}
                            className="mt-0.5 accent-indigo-500 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-100">{p.label}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                                    p.origin === 'project-built'
                                      ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                      : 'bg-slate-800 text-slate-300 border-slate-700'
                                  }`}
                                >
                                  {p.origin === 'project-built'
                                    ? 'Project-built Policy'
                                    : 'Kernel (SCHED_OTHER)'}
                                </span>
                              </div>
                              {!p.available && (
                                <span className="text-[10px] font-mono text-amber-400">
                                  Unavailable
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                              {p.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Pinned Sticky Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-t border-slate-800/90 bg-slate-950/60 shrink-0">
              <div className="text-[11px] font-mono text-slate-400 truncate max-w-xs sm:max-w-sm">
                <span className="text-slate-200">{selectedSummaryTarget}</span>
                <span className="mx-1.5 text-slate-600">·</span>
                <span className="text-indigo-300">{activePolicyInfo?.label || policy}</span>
              </div>

              <div className="flex items-center gap-3 ml-auto">
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  disabled={isLoading}
                  className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading || launchBlocked}
                  className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isLoading && (
                    <span className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  )}
                  Launch
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
