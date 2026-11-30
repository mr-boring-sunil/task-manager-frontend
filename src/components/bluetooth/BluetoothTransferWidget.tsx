/**
 * Bluetooth Background Transfer Widget
 * Floating bottom-right corner widget displaying active file transfers,
 * progress indicator, and queued transfers over Bluetooth OBEX.
 *
 * Persists across route navigation via BluetoothContext.
 * Raspberry Pi Task Manager — Dashboard
 */

import React, { useState } from 'react';
import {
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
  Bluetooth,
} from 'lucide-react';
import { useBluetooth } from '../../context/BluetoothContext';
import { formatBytes } from '../../utils/formatBytes';

export const BluetoothTransferWidget: React.FC = () => {
  const {
    transfers,
    cancelQueuedTransfer,
    clearCompletedTransfers,
    retryTransfer,
  } = useBluetooth();

  const [minimized, setMinimized] = useState<boolean>(false);
  const [manuallyHidden, setManuallyHidden] = useState<boolean>(false);

  // If no transfers exist or manually hidden (when no active transfer), render nothing
  const activeTransfer = transfers.find((t) => t.status === 'sending');
  const queuedTransfers = transfers.filter((t) => t.status === 'queued');
  const finishedTransfers = transfers.filter((t) =>
    ['completed', 'failed', 'cancelled'].includes(t.status)
  );

  // Automatically un-hide if a new transfer is added or active
  React.useEffect(() => {
    if (activeTransfer || queuedTransfers.length > 0) {
      setManuallyHidden(false);
    }
  }, [activeTransfer, queuedTransfers.length]);

  if (transfers.length === 0 || manuallyHidden) {
    return null;
  }

  // ─── Minimized Compact View ──────────────────────────────────────────
  if (minimized) {
    return (
      <div
        onClick={() => setMinimized(false)}
        className="fixed bottom-4 right-4 z-[9990] flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-slate-900/95 border border-indigo-500/50 shadow-2xl shadow-black/80 backdrop-blur-md cursor-pointer hover:border-indigo-400 transition select-none animate-in fade-in slide-in-from-bottom-2 duration-150"
      >
        <div className="relative">
          {activeTransfer ? (
            <div className="w-7 h-7 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
            </div>
          ) : finishedTransfers.some((t) => t.status === 'failed') ? (
            <div className="w-7 h-7 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center">
              <AlertCircle className="w-4 h-4" />
            </div>
          ) : (
            <div className="w-7 h-7 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          )}
        </div>

        <div className="min-w-0 pr-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-100 font-mono truncate max-w-[140px]">
              {activeTransfer
                ? activeTransfer.fileName
                : queuedTransfers.length > 0
                ? `${queuedTransfers.length} in queue`
                : 'Transfers complete'}
            </span>
            {activeTransfer && (
              <span className="text-[10px] font-mono font-bold text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">
                {Math.round(activeTransfer.progress)}%
              </span>
            )}
          </div>
          {activeTransfer && queuedTransfers.length > 0 && (
            <p className="text-[10px] font-mono text-slate-400">
              +{queuedTransfers.length} more in queue
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMinimized(false);
          }}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
          title="Expand"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>
    );
  }

  // ─── Expanded Full Card View ──────────────────────────────────────────
  return (
    <div className="fixed bottom-4 right-4 z-[9990] w-[350px] sm:w-[390px] max-w-[calc(100vw-32px)] rounded-2xl bg-slate-900/95 border border-slate-700/80 shadow-2xl shadow-black/90 backdrop-blur-md overflow-hidden flex flex-col max-h-[500px] animate-in fade-in slide-in-from-bottom-3 duration-200">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="px-4 py-3 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-400">
            <Bluetooth className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-semibold text-slate-100 font-mono flex items-center gap-2">
              Bluetooth Transfers
              {activeTransfer && (
                <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
              )}
            </h4>
            <p className="text-[10px] font-mono text-slate-400">
              {activeTransfer ? 'Sending in background' : 'All queued tasks finished'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {finishedTransfers.length > 0 && (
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
          {!activeTransfer && (
            <button
              type="button"
              onClick={() => setManuallyHidden(true)}
              title="Close widget"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* ── Scrollable Body ─────────────────────────────────────────────── */}
      <div className="p-3 overflow-y-auto space-y-3 flex-1 text-xs font-mono">
        {/* Active Transfer Card */}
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

            {/* Animated Progress Bar */}
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-sky-400 transition-all duration-300 ease-out"
                style={{ width: `${Math.max(5, Math.min(100, activeTransfer.progress))}%` }}
              />
            </div>
          </div>
        )}

        {/* Queued Transfers Section */}
        {queuedTransfers.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400 px-1 font-semibold uppercase tracking-wider">
              <span>Queue ({queuedTransfers.length})</span>
              <span className="text-[10px] text-slate-500 lowercase">sequential (OBEX)</span>
            </div>
            <div className="space-y-1.5">
              {queuedTransfers.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-800/40 border border-slate-800 hover:border-slate-700 transition"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-4 text-[10px] text-slate-500 font-bold shrink-0">
                      #{idx + 1}
                    </span>
                    <Clock className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-slate-200 truncate font-medium">{item.fileName}</p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {item.deviceName}{' '}
                        {item.fileSize > 0 && `· ${formatBytes(item.fileSize)}`}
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
          </div>
        )}

        {/* Finished Transfers Section */}
        {finishedTransfers.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400 px-1 font-semibold uppercase tracking-wider">
              <span>Finished ({finishedTransfers.length})</span>
            </div>
            <div className="space-y-1.5">
              {finishedTransfers.map((item) => {
                const isSuccess = item.status === 'completed';
                const isFailed = item.status === 'failed';
                const isCancelled = item.status === 'cancelled';

                return (
                  <div
                    key={item.id}
                    className={`flex items-start justify-between gap-2 p-2 rounded-xl border transition ${
                      isSuccess
                        ? 'bg-emerald-950/20 border-emerald-500/20'
                        : isFailed
                        ? 'bg-rose-950/20 border-rose-500/20'
                        : 'bg-slate-800/30 border-slate-800'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      {isSuccess && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      )}
                      {isFailed && (
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      )}
                      {isCancelled && (
                        <XCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                      )}

                      <div className="min-w-0">
                        <p
                          className={`truncate font-medium ${
                            isSuccess
                              ? 'text-emerald-200'
                              : isFailed
                              ? 'text-rose-200'
                              : 'text-slate-400'
                          }`}
                        >
                          {item.fileName}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {item.deviceName}{' '}
                          {item.fileSize > 0 && `· ${formatBytes(item.fileSize)}`}
                        </p>
                        {isFailed && item.error && (
                          <p className="text-[10px] text-rose-400 font-mono mt-0.5 break-words">
                            {item.error}
                          </p>
                        )}
                      </div>
                    </div>

                    {isFailed && (
                      <button
                        type="button"
                        onClick={() => retryTransfer(item.id)}
                        title="Retry transfer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[10px] font-mono transition shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div className="px-4 py-2 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between text-[11px] font-mono text-slate-400 shrink-0">
        <span>
          {activeTransfer
            ? 'Sending 1 of ' + (queuedTransfers.length + 1)
            : `${transfers.length} total transfer${transfers.length > 1 ? 's' : ''}`}
        </span>
        <button
          type="button"
          onClick={() => setMinimized(true)}
          className="text-xs text-indigo-400 hover:text-indigo-300 font-medium transition"
        >
          Minimize
        </button>
      </div>
    </div>
  );
};
