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
  const readyForStreamRef = useRef<boolean>(false);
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

  const mergeRunList = useCallback(
    (incoming: ScriptRun[]) => {
      incoming.forEach(notifyTerminalIfNeeded);
      setRuns(incoming);
    },
    [notifyTerminalIfNeeded]
  );

  const upsertSingleRun = useCallback(
    (run: ScriptRun) => {
      notifyTerminalIfNeeded(run);
      setRuns((prev) => {
        const idx = prev.findIndex((r) => r.id === run.id);
        if (idx === -1) return [run, ...prev];
        const next = [...prev];
        next[idx] = run;
        return next;
      });
    },
    [notifyTerminalIfNeeded]
  );

  const fetchRuns = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const list = await runService.listRuns();
      mergeRunList(list);
    } catch (_) {
    } finally {
      setLoading(false);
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
      setRuns([]);
      setSchedulerStatus(null);
      setSelectedRunId(null);
      setNotifications([]);
      prevStatesRef.current.clear();
      readyForStreamRef.current = false;
      prevConnRef.current = 'disconnected';
      return;
    }

    // Fetch current state before applying live SSE updates
    readyForStreamRef.current = false;
    fetchRuns().finally(() => {
      readyForStreamRef.current = true;
    });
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
          if (state === 'connected' && prevConn !== 'connected') {
            readyForStreamRef.current = false;
            fetchRuns().finally(() => {
              readyForStreamRef.current = true;
            });
          }
        },
        onData: (payload) => {
          if (!readyForStreamRef.current) return;
          if (payload && Array.isArray(payload.runs)) {
            mergeRunList(payload.runs);
          }
        },
        onEvent: (_evtName, payload) => {
          if (!readyForStreamRef.current) return;
          if (payload && payload.run) {
            upsertSingleRun(payload.run);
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
