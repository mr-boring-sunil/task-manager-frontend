/**
 * Run Details Drawer
 * Displays scheduling summary, bounded timeline, kernel & policy provenance,
 * output artifacts, Send via Bluetooth device picker, and explicit post-transfer deletion.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  RefreshCw,
  Square,
  Cpu,
  Clock,
  Activity,
  FileText,
  Send,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Info,
  Loader2,
} from 'lucide-react';
import { ScriptRunDetails, RunArtifact } from '../../types/runs';
import { runService } from '../../services/runService';
import { storageService } from '../../services/storageService';
import { useRuns } from '../../context/RunsContext';
import { useBluetooth } from '../../context/BluetoothContext';
import { formatBytes } from '../../utils/formatBytes';
import { formatDate } from '../../utils/formatDate';

interface RunDetailsDrawerProps {
  runId: string;
  onClose: () => void;
}

export const RunDetailsDrawer: React.FC<RunDetailsDrawerProps> = ({ runId, onClose }) => {
  const { stopRun, fetchRuns } = useRuns();
  const { pairedDevices, devices, fetchPairedDevices, fetchDevices } = useBluetooth();

  const [details, setDetails] = useState<ScriptRunDetails | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [stopping, setStopping] = useState<boolean>(false);

  const [sendingFile, setSendingFile] = useState<string | null>(null);
  const [selectedMac, setSelectedMac] = useState<string>('');
  const [transferMsg, setTransferMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [deletingFile, setDeletingFile] = useState<string | null>(null);

  const loadDetails = useCallback(async () => {
    try {
      const data = await runService.getRunDetails(runId);
      setDetails(data);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load run details');
    } finally {
      setLoading(false);
    }
  }, [runId]);

  useEffect(() => {
    setLoading(true);
    loadDetails();
    fetchPairedDevices();
    fetchDevices();
  }, [loadDetails, fetchPairedDevices, fetchDevices]);

  // Poll live details while run is active
  useEffect(() => {
    if (!details || !['Starting', 'Running'].includes(details.state)) return;
    const timer = setInterval(loadDetails, 1000);
    return () => clearInterval(timer);
  }, [details?.state, loadDetails]);

  const availableDevices = React.useMemo(() => {
    const map = new Map<string, { mac: string; name: string }>();
    [...pairedDevices, ...devices].forEach((d) => {
      if (d.paired || d.connected) {
        map.set(d.mac, { mac: d.mac, name: d.name || d.mac });
      }
    });
    return Array.from(map.values());
  }, [pairedDevices, devices]);

  useEffect(() => {
    if (!selectedMac && availableDevices.length > 0) {
      setSelectedMac(availableDevices[0].mac);
    }
  }, [availableDevices, selectedMac]);

  const handleStop = async () => {
    setStopping(true);
    try {
      await stopRun(runId);
      await loadDetails();
    } catch (err: any) {
      setTransferMsg({ type: 'err', text: err.message || 'Failed to stop run' });
    } finally {
      setStopping(false);
    }
  };

  const handleSendArtifact = async (artifact: RunArtifact) => {
    if (!selectedMac) {
      setTransferMsg({ type: 'err', text: 'Select a paired Bluetooth device first.' });
      return;
    }
    setSendingFile(artifact.filename);
    setTransferMsg(null);
    try {
      const res = await runService.sendArtifactViaBluetooth(runId, artifact.filename, selectedMac);
      if (res.success) {
        setTransferMsg({ type: 'ok', text: `Sent '${artifact.filename}' to ${selectedMac}` });
        await loadDetails();
      } else {
        setTransferMsg({ type: 'err', text: res.error || 'Bluetooth send failed' });
      }
    } catch (err: any) {
      setTransferMsg({ type: 'err', text: err.message || 'Bluetooth send failed' });
    } finally {
      setSendingFile(null);
    }
  };

  const handleDeleteArtifact = async (artifact: RunArtifact) => {
    setDeletingFile(artifact.filename);
    setTransferMsg(null);
    try {
      await runService.deleteArtifact(runId, artifact.filename);
      setTransferMsg({ type: 'ok', text: `Deleted artifact '${artifact.filename}'` });
      await loadDetails();
      await fetchRuns();
    } catch (err: any) {
      setTransferMsg({ type: 'err', text: err.message || 'Failed to delete artifact' });
    } finally {
      setDeletingFile(null);
    }
  };

  const isActive = details ? ['Starting', 'Running'].includes(details.state) : false;
  const summary = details?.summary;

  const resultsDirectory = details?.resultsDirectory === undefined
    ? (details?.outputDir.includes('/Task Manager/Runs/') ? details.outputDir : null)
    : details.resultsDirectory;

  return (
    <div className="fixed inset-y-0 right-0 z-[9995] w-full max-w-xl bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-950/70 shrink-0">
        <div className="min-w-0 pr-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-100 truncate">
              {details?.sourceFilename || 'Run Details'}
            </h2>
            {details && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                  details.state === 'Completed'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : details.state === 'Failed'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : details.state === 'Stopped'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                }`}
              >
                {details.state}
              </span>
            )}
          </div>
          <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
            {details?.id || runId} {details?.pid ? `• PID ${details.pid}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isActive && (
            <button
              type="button"
              onClick={handleStop}
              disabled={stopping}
              className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-mono flex items-center gap-1.5 disabled:opacity-50"
            >
              {stopping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Square className="w-3.5 h-3.5" />}
              <span>Stop</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadDetails}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            aria-label="Refresh run details"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            aria-label="Close run details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
        {error ? (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300">
            {error}
          </div>
        ) : !details ? (
          <div className="py-12 text-center text-slate-400 font-mono">Loading run details...</div>
        ) : (
          <>
            {/* Policy & Execution Metadata */}
            <section className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2.5 font-mono">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Policy:</span>
                  <span className="text-slate-100 font-semibold uppercase">{details.policy}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] border ${
                      details.policyOrigin === 'project-built'
                        ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {details.policyOrigin === 'project-built'
                      ? 'Project-built Policy (sched_ext)'
                      : 'Kernel Scheduler (SCHED_OTHER)'}
                  </span>
                </div>
                {details.kernelVersion && (
                  <span className="text-[11px] text-slate-400">Kernel {details.kernelVersion}</span>
                )}
              </div>

              {details.policy === 'idle' && isActive && details.activityStatus && (
                <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center gap-2">
                  <Cpu className="w-4 h-4 shrink-0" />
                  <span>{details.activityStatus}</span>
                </div>
              )}

              {details.failureReason && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{details.failureReason}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div>
                  <span className="text-slate-500 block">Source Path</span>
                  <span className="text-slate-300 break-all">{details.sourcePath}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Exit Result</span>
                  <span className="text-slate-200">
                    {details.exitSignal
                      ? `Signal ${details.exitSignal}`
                      : details.exitCode !== null
                      ? `Exit code ${details.exitCode}`
                      : 'Active'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Started</span>
                  <span className="text-slate-300">
                    {details.startedAt ? formatDate(details.startedAt) : 'Pending'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Ended</span>
                  <span className="text-slate-300">
                    {details.endedAt ? formatDate(details.endedAt) : '—'}
                  </span>
                </div>
              </div>
            </section>

            {/* Scheduling Summary */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Scheduling Summary</span>
                </h3>
                {summary && summary.droppedEvents > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    {summary.droppedEvents} dropped events
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase">CPU Time</span>
                  <span className="text-sm font-bold text-rose-400">
                    {summary ? `${summary.cpuTimeMs.toFixed(2)} ms` : '0.00 ms'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase">Runnable Wait</span>
                  <span className="text-sm font-bold text-amber-400">
                    {summary ? `${summary.runnableWaitMs.toFixed(2)} ms` : '0.00 ms'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase">Dispatches</span>
                  <span className="text-sm font-bold text-sky-400">
                    {summary?.dispatches ?? 0}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase">Migrations</span>
                  <span className="text-sm font-bold text-emerald-400">
                    {summary?.migrations ?? 0}
                  </span>
                </div>
              </div>
            </section>

            {/* Scheduling Timeline */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  <span>Recent Scheduling Timeline</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-500">
                  {details.timeline.length} events
                </span>
              </div>

              {summary && !summary.telemetryAvailable && (
                <div className="p-3 rounded-xl bg-slate-800/70 border border-slate-700 text-slate-300 flex items-start gap-2">
                  <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-amber-200">Scheduling timeline unavailable</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {summary.telemetryUnavailableReason ||
                        'Kernel scheduling event collection is unavailable; showing lifecycle and available counters.'}
                    </p>
                  </div>
                </div>
              )}

              {details.timeline.length > 0 && (
                <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70 divide-y divide-slate-800/80 font-mono text-[11px]">
                  {details.timeline.map((evt, idx) => (
                    <div key={`${evt.tsNs}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-indigo-300 font-semibold">{evt.type}</span>
                        {evt.detail && (
                          <span className="text-slate-300 ml-2">{evt.detail}</span>
                        )}
                      </div>
                      <span className="text-slate-500 shrink-0">
                        CPU {evt.cpu} · PID {evt.pid}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Output Artifacts & Bluetooth Return */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Output Artifacts</span>
                </h3>
                {availableDevices.length > 0 && (
                  <select
                    aria-label="Target Bluetooth device"
                    value={selectedMac}
                    onChange={(e) => setSelectedMac(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-200"
                  >
                    {availableDevices.map((d) => (
                      <option key={d.mac} value={d.mac}>
                        {d.name} ({d.mac})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {transferMsg && (
                <div
                  className={`p-2.5 rounded-xl border text-[11px] font-mono ${
                    transferMsg.type === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {transferMsg.text}
                </div>
              )}

              {details.summary?.outputPublicationError && (
                <p role="alert" className="text-xs text-amber-300">{details.summary.outputPublicationError}</p>
              )}
              {resultsDirectory && (
                <Link
                  to={`/storage?path=${encodeURIComponent(resultsDirectory)}`}
                  onClick={onClose}
                  className="text-xs text-indigo-300 hover:underline"
                >
                  Open results folder
                </Link>
              )}

              {details.artifacts.length === 0 ? (
                <p className="text-[11px] font-mono text-slate-500">
                   {details.summary?.outputPublicationEmpty
                    ? 'No output files were produced.'
                    : 'No output files are currently available.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/60">
                  {details.artifacts.map((art) => (
                    <div
                      key={art.id}
                      className="p-3 flex flex-wrap items-center justify-between gap-2 font-mono"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-200 font-semibold truncate">{art.filename}</span>
                          {art.btSent && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" />
                              Sent via Bluetooth
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500">
                          {formatBytes(art.sizeBytes)}
                          {art.sentAt ? ` · Sent ${formatDate(art.sentAt)}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {resultsDirectory && (
                          <button
                            type="button"
                            className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 text-[11px]"
                            onClick={() => storageService.downloadFile(art.filePath, art.filename)
                              .catch((error: Error) => setTransferMsg({ type: 'err', text: error.message }))}
                          >
                            Download
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={sendingFile === art.filename || availableDevices.length === 0}
                          onClick={() => handleSendArtifact(art)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-[11px] disabled:opacity-40"
                        >
                          {sendingFile === art.filename ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          <span>Send via Bluetooth</span>
                        </button>

                        <button
                          type="button"
                          disabled={!art.deletable || deletingFile === art.filename}
                          onClick={() => handleDeleteArtifact(art)}
                          title={
                            art.deletable
                              ? 'Delete transferred artifact (keeps run history)'
                              : 'Available after run ends and Bluetooth transfer is confirmed'
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 text-rose-300 border border-rose-500/30 text-[11px] disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {deletingFile === art.filename ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Trash2 className="w-3 h-3" />
                          )}
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
