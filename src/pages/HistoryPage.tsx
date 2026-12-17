import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useRuns } from '../context/RunsContext';
import { runService } from '../services/runService';
import { ScriptRun } from '../types/runs';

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

  if (!allowed) return <p>You don’t have permission to view run history.</p>;

  function reset() {
    setRows([]);
    setNext(null);
    setCursor(undefined);
    setLoading(true);
    setRefresh(value => value + 1);
  }

  return (
    <section aria-label="Run history" className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          Status
          <select value={state} onChange={event => { setState(event.target.value); reset(); }}
            className="rounded border border-slate-700 bg-slate-900 p-2">
            <option value="">All statuses</option>
            {['Starting', 'Running', 'Completed', 'Failed', 'Stopped'].map(value =>
              <option key={value}>{value}</option>)}
          </select>
        </label>
        <button type="button" onClick={reset} className="rounded border border-slate-700 px-3 py-2">Refresh</button>
      </div>

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-800">
          <table className="w-full text-left text-sm [&_td]:p-3 [&_th]:p-3">
            <thead className="bg-slate-900">
              <tr>{['Run', 'Policy', 'Status', 'Started', 'Duration', 'Exit code'].map(label =>
                <th key={label} scope="col">{label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(run => {
                const duration = run.startedAt && run.endedAt
                  ? Math.max(0, Date.parse(run.endedAt) - Date.parse(run.startedAt))
                  : null;
                return (
                  <tr key={run.id} className="border-t border-slate-800">
                    <td><button type="button" onClick={() => openRunDetails(run.id)}
                      className="text-indigo-300 hover:underline">{run.sourceFilename}</button></td>
                    <td>{{ 'linux-default': 'Linux Default', fifo: 'FIFO', sjf: 'SJF', rr: 'Round Robin', idle: 'Idle' }[run.policy]}</td>
                    <td>{run.state}</td>
                    <td>{run.startedAt ? new Date(run.startedAt).toLocaleString() : '—'}</td>
                    <td>{duration === null ? '—' : `${(duration / 1000).toFixed(2)} s`}</td>
                    <td>{run.exitCode ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {loading && <p role="status">Loading run history…</p>}
      {error && <p role="alert">Couldn’t load run history. Use Refresh to try again.</p>}
      {!loading && !error && rows.length === 0 && <p>No runs match this status.</p>}
      {next && !error && (
        <button type="button" disabled={loading} onClick={() => { setLoading(true); setCursor(next); }}
          className="rounded border border-slate-700 px-3 py-2 disabled:opacity-50">Load more</button>
      )}
    </section>
  );
}
