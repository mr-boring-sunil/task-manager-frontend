/**
 * Runs Context & Hook
 * Global state for scheduled script runs, scheduler readiness, SSE live updates
 * with reconnect REST reconciliation, notifications, and Run Details drawer.
 * Raspberry Pi Task Manager — Dashboard
 */

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import {
  CreateRunPayload,
  SchedulerReadiness,
  ScriptRun,
} from '../types/runs';
import { runService } from '../services/runService';
import { streamManager } from '../services/streamService';
import { useAuth } from './AuthContext';
import { ActivityPanel } from '../components/runs/ActivityPanel';
import { RunDetailsDrawer } from '../components/runs/RunDetailsDrawer';

export interface RunNotification {
  id: string;
  runId: string;
  scriptName: string;
  policy: string;
  state: 'Completed' | 'Failed' | 'Stopped';
  message: string;
  createdAt: number;
}

interface RunsContextType {
  runs: ScriptRun[];
  schedulerStatus: SchedulerReadiness | null;
  selectedRunId: string | null;
  notifications: RunNotification[];
  loading: boolean;
  fetchRuns: () => Promise<void>;
  fetchSchedulerStatus: () => Promise<SchedulerReadiness | null>;
  createRun: (payload: CreateRunPayload) => Promise<ScriptRun>;
  stopRun: (runId: string) => Promise<ScriptRun>;
  openRunDetails: (runId: string) => void;
  closeRunDetails: () => void;
  dismissNotification: (id: string) => void;
}

const RunsContext = createContext<RunsContextType | undefined>(undefined);

const TERMINAL_STATES = new Set(['Completed', 'Failed', 'Stopped']);

export const RunsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [runs, setRuns] = useState<ScriptRun[]>([]);
  const [schedulerStatus, setSchedulerStatus] = useState<SchedulerReadiness | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<RunNotification[]>([]);
  const [loading, setLoading] = useState(false);

  const prevStatesRef = useRef<Map<string, string>>(new Map());
  const prevConnRef = useRef<string>('disconnected');

  const notifyTerminalIfNeeded = useCallback((run: ScriptRun) => {
    const prev = prevStatesRef.current.get(run.id);
    prevStatesRef.current.set(run.id, run.state);

    if (
      prev &&
      !TERMINAL_STATES.has(prev) &&
      TERMINAL_STATES.has(run.state)
    ) {
      const notifId = `notif-${run.id}-${Date.now()}`;
      const msg =
        run.state === 'Completed'
          ? `${run.sourceFilename} completed (${run.policy})`
          : run.state === 'Stopped'
          ? `${run.sourceFilename} stopped`
          : `${run.sourceFilename} failed${run.failureReason ? `: ${run.failureReason}` : ''}`;

      setNotifications((curr) => [
        {
          id: notifId,
          runId: run.id,
          scriptName: run.sourceFilename,
          policy: run.policy,
          state: run.state as 'Completed' | 'Failed' | 'Stopped',
          message: msg,
          createdAt: Date.now(),
        },
        ...curr.slice(0, 4),
      ]);
    }
  }, []);

  const sessionStarted = useRef(Date.now());
  const activity = useRef(new Map<string, ScriptRun>());
  const session = useRef(0);

  const mergeRunList = useCallback((incoming: ScriptRun[], local = false) => {
    for (const run of incoming) {
      const previous = activity.current.get(run.id);
      const finished = TERMINAL_STATES.has(run.state);
      if (previous && (previous.updatedAt > run.updatedAt ||
          (TERMINAL_STATES.has(previous.state) && !finished))) continue;
      if (!previous && finished && !local &&
          (!run.endedAt || Date.parse(run.endedAt) < sessionStarted.current)) continue;
      activity.current.set(run.id, run);
      notifyTerminalIfNeeded(run);
    }
    setRuns([...activity.current.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }, [notifyTerminalIfNeeded]);

  const upsertSingleRun = useCallback((run: ScriptRun) => mergeRunList([run], true), [mergeRunList]);

  const fetchRuns = useCallback(async () => {
    if (!isAuthenticated) return;
    const generation = session.current;
    setLoading(true);
    try {
      const live = await runService.listActiveRuns();
      if (generation !== session.current) return;
      const activeIds = new Set(live.map(run => run.id));
      const missing = [...activity.current.values()].filter(run =>
        !TERMINAL_STATES.has(run.state) && !activeIds.has(run.id));
      mergeRunList(live);
      const resolved = await Promise.allSettled(missing.map(run => runService.getRunDetails(run.id)));
      if (generation === session.current) {
        mergeRunList(resolved.flatMap(result => result.status === 'fulfilled' ? [result.value] : []));
      }
    } catch {
      // Keep the last known activity until the stream or next reconciliation succeeds.
    } finally {
      if (generation === session.current) setLoading(false);
    }
  }, [isAuthenticated, mergeRunList]);

  const fetchSchedulerStatus = useCallback(async () => {
    if (!isAuthenticated) return null;
    try {
      const status = await runService.getSchedulerStatus();
      setSchedulerStatus(status);
      return status;
    } catch (_) {
      return null;
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      session.current++;
      activity.current.clear();
      sessionStarted.current = Date.now();
      setRuns([]);
      setSchedulerStatus(null);
      setSelectedRunId(null);
      setNotifications([]);
      prevStatesRef.current.clear();
      prevConnRef.current = 'disconnected';
      return;
    }

    void fetchRuns();
    fetchSchedulerStatus();

    const subId = `runs-ctx-${Date.now()}`;
    const unsubscribe = streamManager.subscribe<{ runs: ScriptRun[] }>(
      'runs',
      {
        id: subId,
        onStateChange: (state) => {
          const prevConn = prevConnRef.current;
          prevConnRef.current = state;
          // On reconnect (error/disconnected -> connected), fetch current state before resuming live updates
          if (state === 'connected' && prevConn !== 'connected') void fetchRuns();
        },
        onData: (payload) => {
          if (payload && Array.isArray(payload.runs)) {
            mergeRunList(payload.runs);
          }
        },
        onEvent: (_evtName, payload) => {
          if (payload && payload.run) {
            mergeRunList([payload.run]);
          }
        },
      },
      1000
    );

    return () => {
      unsubscribe();
    };
  }, [isAuthenticated, fetchRuns, fetchSchedulerStatus, mergeRunList, upsertSingleRun]);

  const createRun = useCallback(
    async (payload: CreateRunPayload) => {
      const run = await runService.createRun(payload);
      upsertSingleRun(run);
      return run;
    },
    [upsertSingleRun]
  );

  const stopRun = useCallback(
    async (runId: string) => {
      const run = await runService.stopRun(runId);
      upsertSingleRun(run);
      return run;
    },
    [upsertSingleRun]
  );

  const openRunDetails = useCallback((runId: string) => {
    setSelectedRunId(runId);
  }, []);

  const closeRunDetails = useCallback(() => {
    setSelectedRunId(null);
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  return (
    <RunsContext.Provider
      value={{
        runs,
        schedulerStatus,
        selectedRunId,
        notifications,
        loading,
        fetchRuns,
        fetchSchedulerStatus,
        createRun,
        stopRun,
        openRunDetails,
        closeRunDetails,
        dismissNotification,
      }}
    >
      {children}
      {isAuthenticated && <ActivityPanel />}
      {isAuthenticated && selectedRunId && (
        <RunDetailsDrawer
          runId={selectedRunId}
          onClose={closeRunDetails}
        />
      )}
    </RunsContext.Provider>
  );
};

export const useRuns = (): RunsContextType => {
  const ctx = useContext(RunsContext);
  if (!ctx) {
    throw new Error('useRuns must be used within RunsProvider');
  }
  return ctx;
};

export const useOptionalRuns = (): RunsContextType | null => {
  return useContext(RunsContext) ?? null;
};
