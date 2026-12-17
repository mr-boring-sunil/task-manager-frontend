/**
 * Bottom-Right Activity Panel
 * Unified floating panel with Runs and Bluetooth tabs persisting across authenticated pages.
 * Displays active/finished script runs, policy origin badges, Idle waiting status,
 * run notifications, and Bluetooth OBEX file transfers.
 */

import { Link } from 'react-router-dom';
import React, { useState, useEffect } from 'react';
import {
  Activity,
  Bluetooth,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
  X,
  RotateCcw,
  Clock,
  Trash2,
  Play,
  Cpu,
} from 'lucide-react';
import { useRuns } from '../../context/RunsContext';
import { useBluetooth } from '../../context/BluetoothContext';
import { formatBytes } from '../../utils/formatBytes';
import { RunState } from '../../types/runs';

function runStateBadgeClass(state: RunState): string {
  switch (state) {
    case 'Completed':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'Failed':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    case 'Stopped':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'Running':
    case 'Starting':
    default:
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
  }
}

export const ActivityPanel: React.FC = () => {
  const {
    runs,
    notifications,
    openRunDetails,
    dismissNotification,
  } = useRuns();

  const {
    transfers,
    cancelQueuedTransfer,
    clearCompletedTransfers,
    retryTransfer,
  } = useBluetooth();

  const [activeTab, setActiveTab] = useState<'runs' | 'bluetooth'>('runs');
  const [minimized, setMinimized] = useState<boolean>(false);
  const [manuallyHidden, setManuallyHidden] = useState<boolean>(false);

  const activeRuns = runs.filter((r) => r.state === 'Starting' || r.state === 'Running');
  const activeTransfer = transfers.find((t) => t.status === 'sending');
  const queuedTransfers = transfers.filter((t) => t.status === 'queued');
  const finishedTransfers = transfers.filter((t) =>
    ['completed', 'failed', 'cancelled'].includes(t.status)
  );

  // Auto-open when new active runs or transfers appear
  useEffect(() => {
    if (activeRuns.length > 0) {
      setManuallyHidden(false);
    }
  }, [activeRuns.length]);

  useEffect(() => {
    if (activeTransfer || queuedTransfers.length > 0) {
      setManuallyHidden(false);
      setActiveTab('bluetooth');
    }
  }, [activeTransfer, queuedTransfers.length]);

  const hasContent = runs.length > 0 || transfers.length > 0 || notifications.length > 0;

  if (!hasContent && manuallyHidden) {
    return null;
  }

  // Minimized Pill (also shown when no items yet if not hidden, or when minimized)
  if (minimized || !hasContent) {
    return (
      <div className="fixed bottom-4 right-4 z-[9990] flex flex-col items-end gap-2">
        {notifications.map((n) => (
          <div
            key={n.id}
            onClick={() => openRunDetails(n.runId)}
            className="max-w-xs px-3 py-2 rounded-xl bg-slate-900/95 border border-slate-700 shadow-xl flex items-center gap-2 text-xs font-mono cursor-pointer hover:border-indigo-400 transition"
          >
            {n.state === 'Completed' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : n.state === 'Stopped' ? (
              <XCircle className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="text-slate-200 truncate">{n.message}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dismissNotification(n.id);
              }}
              className="text-slate-500 hover:text-slate-200 shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() => {
            setManuallyHidden(false);
            setMinimized(false);
          }}
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-slate-900/95 border border-slate-700/90 hover:border-indigo-400 shadow-2xl shadow-black/80 backdrop-blur-md transition select-none text-xs font-mono"
        >
          <Activity className={`w-4 h-4 ${activeRuns.length > 0 ? 'text-sky-400 animate-pulse' : 'text-indigo-400'}`} />
          <span className="text-slate-100 font-semibold">Activity</span>
          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">
            Runs: {runs.length}
          </span>
          {transfers.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px]">
              BT: {transfers.length}
            </span>
          )}
          <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-[9990] flex flex-col items-end gap-2">
      {/* Terminal Run Notifications */}
      {notifications.map((n) => (
        <div
          key={n.id}
          onClick={() => openRunDetails(n.runId)}
          className={`w-[350px] sm:w-[390px] max-w-[calc(100vw-32px)] px-3.5 py-2.5 rounded-xl border shadow-xl backdrop-blur-md flex items-center justify-between gap-2 text-xs font-mono cursor-pointer transition ${
            n.state === 'Completed'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
              : n.state === 'Stopped'
              ? 'bg-amber-950/90 border-amber-500/40 text-amber-200'
              : 'bg-rose-950/90 border-rose-500/40 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {n.state === 'Completed' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : n.state === 'Stopped' ? (
              <XCircle className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="truncate">{n.message}</span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismissNotification(n.id);
            }}
            className="text-slate-400 hover:text-white shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}

      {/* Main Bottom-Right Panel */}
      <div className="w-[360px] sm:w-[400px] max-w-[calc(100vw-32px)] rounded-2xl bg-slate-900/95 border border-slate-700/80 shadow-2xl shadow-black/90 backdrop-blur-md overflow-hidden flex flex-col max-h-[520px]">
        {/* Header & Tabs */}
        <div className="px-3.5 pt-2.5 pb-0 border-b border-slate-800 bg-slate-950/75 shrink-0">
          <div className="flex items-center justify-between pb-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-400">
                <Activity className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-100 font-mono">
                  Activity Monitor
                </h4>
                <p className="text-[10px] font-mono text-slate-400">
                  {activeRuns.length > 0
                    ? `${activeRuns.length} active run${activeRuns.length > 1 ? 's' : ''}`
                    : activeTransfer
                    ? 'Sending file via Bluetooth'
                    : 'Runs & Bluetooth transfers'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {activeTab === 'bluetooth' && finishedTransfers.length > 0 && (
                <button
                  type="button"
                  onClick={clearCompletedTransfers}
                  title="Clear finished items"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setMinimized(true)}
                title="Minimize"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex gap-1 text-xs font-mono">
            <button
              type="button"
              onClick={() => setActiveTab('runs')}
              className={`flex-1 py-2 px-3 border-b-2 flex items-center justify-center gap-1.5 transition ${
                activeTab === 'runs'
                  ? 'border-indigo-500 text-indigo-300 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Play className="w-3 h-3" />
              <span>Runs</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-300">
                {runs.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bluetooth')}
              className={`flex-1 py-2 px-3 border-b-2 flex items-center justify-center gap-1.5 transition ${
                activeTab === 'bluetooth'
                  ? 'border-indigo-500 text-indigo-300 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Bluetooth className="w-3 h-3" />
              <span>Bluetooth</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-300">
                {transfers.length}
              </span>
            </button>
          </div>
        </div>

        {activeTab === 'runs' && (
          <Link to="/history" className="px-3 py-2 text-xs text-indigo-300 hover:underline">View history</Link>
        )}

        {/* Body */}
        <div className="p-3 overflow-y-auto space-y-2 flex-1 text-xs font-mono">
          {activeTab === 'runs' ? (
            runs.length === 0 ? (
              <div className="py-6 text-center text-slate-500 text-[11px]">
                No runs in this session.
              </div>
            ) : (
              runs.map((run) => {
                const isActive = run.state === 'Starting' || run.state === 'Running';
                const isIdleWaiting =
                  run.policy === 'idle' &&
                  isActive &&
                  run.activityStatus &&
                  run.activityStatus.toLowerCase().includes('waiting');

                return (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => openRunDetails(run.id)}
                    className="w-full text-left p-2.5 rounded-xl bg-slate-800/50 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 transition space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100 truncate">
                        {run.sourceFilename}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] border shrink-0 ${runStateBadgeClass(
                          run.state
                        )}`}
                      >
                        {run.state}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-slate-300 uppercase">{run.policy}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            run.policyOrigin === 'project-built'
                              ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                              : 'bg-slate-700/60 text-slate-300 border-slate-600/50'
                          }`}
                        >
                          {run.policyOrigin === 'project-built' ? 'Project-built' : 'Kernel'}
                        </span>
                      </div>
                      {run.pid && (
                        <span className="text-slate-500 shrink-0">PID {run.pid}</span>
                      )}
                    </div>

                    {isIdleWaiting && (
                      <div className="flex items-center gap-1 text-[10px] text-amber-300">
                        <Cpu className="w-3 h-3 animate-pulse shrink-0" />
                        <span>Waiting for idle CPU</span>
                      </div>
                    )}
                    {run.state === 'Failed' && run.failureReason && (
                      <p className="text-[10px] text-rose-400 truncate">
                        {run.failureReason}
                      </p>
                    )}
                  </button>
                );
              })
            )
          ) : transfers.length === 0 ? (
            <div className="py-6 text-center text-slate-500 text-[11px]">
              No active or queued Bluetooth transfers.
            </div>
          ) : (
            <div className="space-y-3">
              {activeTransfer && (
                <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-500/40 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span className="font-semibold text-slate-100 truncate block">
                          {activeTransfer.fileName}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        To: <span className="text-slate-200">{activeTransfer.deviceName}</span>
                        {activeTransfer.fileSize > 0 && (
                          <span className="text-slate-500 ml-1.5">
                            ({formatBytes(activeTransfer.fileSize)})
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                      <span className="text-xs font-bold text-indigo-300">
                        {Math.round(activeTransfer.progress)}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-sky-400 transition-all duration-300 ease-out"
                      style={{ width: `${Math.max(5, Math.min(100, activeTransfer.progress))}%` }}
                    />
                  </div>
                </div>
              )}

              {queuedTransfers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 px-1 font-semibold uppercase tracking-wider">
                    <span>Queue ({queuedTransfers.length})</span>
                    <span className="text-[10px] text-slate-500 lowercase">sequential</span>
                  </div>
                  {queuedTransfers.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-800/40 border border-slate-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-4 text-[10px] text-slate-500 font-bold shrink-0">
                          #{idx + 1}
                        </span>
                        <Clock className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-slate-200 truncate font-medium">{item.fileName}</p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {item.deviceName}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => cancelQueuedTransfer(item.id)}
                        title="Cancel from queue"
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {finishedTransfers.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] text-slate-400 px-1 font-semibold uppercase tracking-wider">
                    Finished ({finishedTransfers.length})
                  </div>
                  {finishedTransfers.map((item) => {
                    const isSuccess = item.status === 'completed';
                    const isFailed = item.status === 'failed';
                    return (
                      <div
                        key={item.id}
                        className={`flex items-start justify-between gap-2 p-2 rounded-xl border ${
                          isSuccess
                            ? 'bg-emerald-950/20 border-emerald-500/20'
                            : isFailed
                            ? 'bg-rose-950/20 border-rose-500/20'
                            : 'bg-slate-800/30 border-slate-800'
                        }`}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          {isSuccess ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : isFailed ? (
                            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-200">{item.fileName}</p>
                            <p className="text-[10px] text-slate-400 truncate">{item.deviceName}</p>
                            {isFailed && item.error && (
                              <p className="text-[10px] text-rose-400 mt-0.5 break-words">{item.error}</p>
                            )}
                          </div>
                        </div>
                        {isFailed && (
                          <button
                            type="button"
                            onClick={() => retryTransfer(item.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[10px] shrink-0"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Retry</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
