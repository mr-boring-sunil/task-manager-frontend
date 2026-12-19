import { ChevronRight, History, RefreshCw, Shield } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer';
import { EmptyState } from '../components/common/EmptyState';
import { LoadingState } from '../components/common/LoadingState';
import { formatDate } from '../utils/formatDate';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useRuns } from '../context/RunsContext';
import { runService } from '../services/runService';
import { ScriptRun } from '../types/runs';

const statusColors = {
  Starting: 'border-sky-500/30 bg-sky-500/15 text-sky-300',
  Running: 'border-sky-500/30 bg-sky-500/15 text-sky-300',
  Completed: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
  Failed: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
  Stopped: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
};

const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-400';

export function HistoryPage() {
  const { hasPermission } = useAuth();
  const { openRunDetails } = useRuns();
  const allowed = hasPermission('process.read');
  const [state, setState] = useState('');
  const [rows, setRows] = useState<ScriptRun[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    setLoading(true);
    setError(false);
    runService.listHistory(state, cursor).then(page => {
      if (cancelled) return;
      setRows(previous => cursor ? [...previous, ...page.runs] : page.runs);
      setNext(page.nextCursor);
    }).catch(() => {
      if (!cancelled) setError(true);
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [allowed, state, cursor, refresh]);

  if (!allowed) return (
    <PageContainer>
      <div className="card-base">
        <EmptyState icon={Shield} title="History unavailable" description="Your account needs permission to view run history." />
      </div>
    </PageContainer>
  );

  function reset() {
    setRows([]);
    setNext(null);
    setCursor(undefined);
    setLoading(true);
    setRefresh(value => value + 1);
  }

  return (
    <PageContainer>
      <section aria-label="Run history" className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
          <label className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400">
            Status
            <select value={state} onChange={event => { setState(event.target.value); reset(); }}
              className={`rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 ${focusRing}`}>
              <option value="">All statuses</option>
              {Object.keys(statusColors).map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <button type="button" onClick={reset} disabled={loading}
            className={`inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50 ${focusRing}`}>
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'motion-safe:animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="card-base min-w-0 overflow-hidden">
          {rows.length > 0 && (
            <div className={`overflow-x-auto ${focusRing}`} tabIndex={0} role="region" aria-label="Run history table">
              <table className="w-full text-left text-xs [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
                <thead className="border-b border-slate-800 bg-slate-900/90 font-mono uppercase tracking-wide text-slate-400">
                  <tr>{['Run', 'Policy', 'Status', 'Started', 'Duration', 'Exit code'].map(label =>
                    <th key={label} scope="col" className="whitespace-nowrap">{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {rows.map(run => {
                    const duration = run.startedAt && run.endedAt
                      ? Math.max(0, Date.parse(run.endedAt) - Date.parse(run.startedAt))
                      : null;
                    return (
                      <tr key={run.id} className="text-slate-300 transition hover:bg-slate-800/40">
                        <td>
                          <button type="button" onClick={() => openRunDetails(run.id)}
                            className={`inline-flex min-w-32 max-w-64 items-center gap-1 rounded text-left font-medium text-slate-100 hover:text-rose-300 ${focusRing}`}>
                            <span className="break-all">{run.sourceFilename}</span>
                            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
                          </button>
                        </td>
                        <td className="whitespace-nowrap">{{ 'linux-default': 'Linux Default', fifo: 'FIFO', sjf: 'SJF', rr: 'Round Robin', idle: 'Idle' }[run.policy]}</td>
                        <td><span className={`rounded-full border px-2 py-0.5 font-mono ${statusColors[run.state]}`}>{run.state}</span></td>
                        <td className="whitespace-nowrap font-mono">{run.startedAt ? formatDate(run.startedAt) : '?'}</td>
                        <td className="whitespace-nowrap font-mono">{duration === null ? '?' : `${(duration / 1000).toFixed(2)} s`}</td>
                        <td className="font-mono">{run.exitCode ?? '?'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {loading && rows.length === 0 && <div role="status"><LoadingState message="Loading run history?" /></div>}
          {error && <p role="alert" className="p-4 text-sm text-rose-300">Couldn?t load run history. Use Refresh to try again.</p>}
          {!loading && !error && rows.length === 0 && (
            <EmptyState icon={History} title={state ? 'No matching runs' : 'No runs yet'}
              description={state ? 'Select another status to see more runs.' : 'Executables and scripts you launch in the app appear here.'} />
          )}
          {next && !error && (
            <div className="flex justify-end border-t border-slate-800 bg-slate-900/60 p-3">
              <button type="button" disabled={loading} onClick={() => { setLoading(true); setCursor(next); }}
                className={`rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50 ${focusRing}`}>
                {loading ? 'Loading more?' : 'Load more'}
              </button>
            </div>
          )}
        </div>
      </section>
    </PageContainer>
  );
}
