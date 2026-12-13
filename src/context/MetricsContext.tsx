import React, { createContext, useContext, useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { OverviewMetrics, PerformanceSample, MetricsHistorySample } from '../types/metrics';
import { StreamConnectionState } from '../types/stream';
import { streamManager } from '../services/streamService';
import { metricsService } from '../services/metricsService';
import { formatTimeOnly } from '../utils/formatDate';
import { formatTemperature } from '../utils/formatTemperature';
import { useBackend } from './BackendContext';
import { useAuth } from './AuthContext';

export interface MetricAlert {
  id: string;
  level: 'warning' | 'danger' | 'info';
  title: string;
  message: string;
  timestamp: number;
}

interface MetricsContextType {
  metrics: OverviewMetrics | null;
  history: PerformanceSample[];
  streamState: StreamConnectionState;
  lastUpdated: Date | null;
  alerts: MetricAlert[];
  dismissAlert: (id: string) => void;
  refreshMetrics: () => Promise<void>;
  isLoading: boolean;
}

const MetricsContext = createContext<MetricsContextType | undefined>(undefined);

const HISTORY_CACHE_PREFIX = 'rpi_taskmgr_metrics_history:';
const MAX_CACHED_SAMPLES = 300;

function toPerformanceSample(raw: MetricsHistorySample): PerformanceSample {
  return {
    timestamp: raw.timestamp,
    timeStr: formatTimeOnly(new Date(raw.timestamp)),
    cpu: raw.cpu ?? 0,
    memory: raw.memory ?? 0,
    temperature: raw.temperature ?? null,
    networkRxBytesPerSec: Math.max(0, raw.networkRxBytesPerSec ?? 0),
    networkTxBytesPerSec: Math.max(0, raw.networkTxBytesPerSec ?? 0),
  };
}

function mergeSamples(
  existing: PerformanceSample[],
  incoming: PerformanceSample[],
  windowSeconds: number
): PerformanceSample[] {
  const cutoff = Date.now() - windowSeconds * 1000;
  const sorted = [...existing, ...incoming]
    .filter((s) => s.timestamp >= cutoff)
    .sort((a, b) => a.timestamp - b.timestamp);

  const deduped: PerformanceSample[] = [];
  for (const sample of sorted) {
    const prev = deduped[deduped.length - 1];
    if (prev && sample.timestamp - prev.timestamp < 250) {
      deduped[deduped.length - 1] = sample;
    } else {
      deduped.push(sample);
    }
  }
  return deduped.slice(-MAX_CACHED_SAMPLES);
}

function readCachedHistory(baseUrl: string, windowSeconds: number): PerformanceSample[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(`${HISTORY_CACHE_PREFIX}${baseUrl}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - windowSeconds * 1000;
    return parsed.filter(
      (s: any) => s && typeof s.timestamp === 'number' && s.timestamp >= cutoff
    );
  } catch {
    return [];
  }
}

function writeCachedHistory(baseUrl: string, samples: PerformanceSample[]): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(`${HISTORY_CACHE_PREFIX}${baseUrl}`, JSON.stringify(samples));
  } catch {
    // Ignore storage quota errors
  }
}

export const MetricsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { baseUrl, isOnline, historyWindowSeconds, refreshRate, tempUnit } = useBackend();
  const { isAuthenticated } = useAuth();
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [history, setHistory] = useState<PerformanceSample[]>(() =>
    readCachedHistory(baseUrl, historyWindowSeconds)
  );
  const [streamState, setStreamState] = useState<StreamConnectionState>('disconnected');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [dismissedAlertIds, setDismissedAlertIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Keep refs to avoid stale state in async callbacks
  const historyRef = useRef<PerformanceSample[]>(history);
  historyRef.current = history;
  const windowRef = useRef<number>(historyWindowSeconds);
  windowRef.current = historyWindowSeconds;
  const baseUrlRef = useRef<string>(baseUrl);
  baseUrlRef.current = baseUrl;

  const commitHistory = useCallback((nextSamples: PerformanceSample[]) => {
    historyRef.current = nextSamples;
    setHistory(nextSamples);
    writeCachedHistory(baseUrlRef.current, nextSamples);
  }, []);

  const handleMetricsData = useCallback(
    (data: OverviewMetrics) => {
      if (!data) return;

      setMetrics(data);
      setLastUpdated(new Date());
      setIsLoading(false);

      const newSample = toPerformanceSample({
        timestamp: Date.now(),
        cpu: data.cpuUtilization ?? 0,
        memory: data.ramUtilizationPercentage ?? 0,
        temperature: data.cpuTemperature,
        networkRxBytesPerSec: data.networkRxBytesPerSec,
        networkTxBytesPerSec: data.networkTxBytesPerSec,
      });

      const updated = mergeSamples(historyRef.current, [newSample], windowRef.current);
      commitHistory(updated);
    },
    [commitHistory]
  );

  // Hydrate cached history when baseUrl changes
  useEffect(() => {
    if (!isAuthenticated) return;
    const cached = readCachedHistory(baseUrl, historyWindowSeconds);
    if (cached.length > 0) {
      commitHistory(cached);
    }
  }, [baseUrl, isAuthenticated, historyWindowSeconds, commitHistory]);

  // Subscribe to SSE metrics stream only when authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      setMetrics(null);
      historyRef.current = [];
      setHistory([]);
      setStreamState('disconnected');
      setLastUpdated(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const subId = 'global-metrics-context';

    const unsubscribe = streamManager.subscribe<OverviewMetrics>(
      'metrics',
      {
        id: subId,
        onData: (data) => {
          handleMetricsData(data);
        },
        onStateChange: (state) => {
          setStreamState(state);
        },
        onError: () => {
          setStreamState('error');
        },
      },
      refreshRate
    );

    return () => {
      unsubscribe();
    };
  }, [isAuthenticated, refreshRate, handleMetricsData]);

  // Initial load via backend rolling history + overview snapshot
  useEffect(() => {
    if (!isAuthenticated) return;

    let isMounted = true;

    if (typeof metricsService.getHistory === 'function') {
      metricsService
        .getHistory(historyWindowSeconds)
        .then((samples) => {
          if (isMounted && Array.isArray(samples) && samples.length > 0) {
            const mapped = samples.map(toPerformanceSample);
            const merged = mergeSamples(historyRef.current, mapped, windowRef.current);
            commitHistory(merged);
            setIsLoading(false);
          }
        })
        .catch(() => {
          // Non-fatal: older backend or offline
        });
    }

    metricsService
      .getOverview()
      .then((data) => {
        if (isMounted && data) {
          handleMetricsData(data);
        }
      })
      .catch(() => {
        // Ignored, SSE or REST fallback will retry
      });

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, baseUrl, historyWindowSeconds, handleMetricsData, commitHistory]);

  // REST polling fallback so graphs continue ticking if SSE is unavailable (Online (REST))
  useEffect(() => {
    if (!isAuthenticated || !isOnline || streamState === 'connected') {
      return;
    }

    const pollMs = Math.max(refreshRate, 1500);
    const timer = setInterval(() => {
      metricsService
        .getOverview()
        .then((data) => {
          if (data) {
            handleMetricsData(data);
          }
        })
        .catch(() => {
          // Transient poll errors are ignored
        });
    }, pollMs);

    return () => clearInterval(timer);
  }, [isAuthenticated, isOnline, streamState, refreshRate, handleMetricsData]);

  const refreshMetrics = async () => {
    try {
      const data = await metricsService.getOverview();
      handleMetricsData(data);
    } catch (err) {
      console.error('Failed to manually refresh metrics:', err);
    }
  };

  // Compute live dashboard warnings
  const alerts = useMemo<MetricAlert[]>(() => {
    const list: MetricAlert[] = [];
    const now = Date.now();

    if (!isOnline) {
      list.push({
        id: 'backend-offline',
        level: 'danger',
        title: 'Backend Offline',
        message: 'Lost connection to Raspberry Pi backend server. Metrics and live updates paused.',
        timestamp: now,
      });
    }

    if (metrics) {
      if (metrics.cpuUtilization > 85) {
        list.push({
          id: 'high-cpu',
          level: 'warning',
          title: 'High CPU Load',
          message: `CPU load is at ${metrics.cpuUtilization.toFixed(1)}%, exceeding normal threshold (85%).`,
          timestamp: now,
        });
      }

      if (metrics.ramUtilizationPercentage > 85) {
        list.push({
          id: 'high-ram',
          level: 'warning',
          title: 'High Memory Usage',
          message: `Physical RAM utilization is at ${metrics.ramUtilizationPercentage.toFixed(1)}%.`,
          timestamp: now,
        });
      }

      if (metrics.diskUtilizationPercentage > 90) {
        list.push({
          id: 'high-disk',
          level: 'danger',
          title: 'Storage Nearly Full',
          message: `Root filesystem usage has reached ${metrics.diskUtilizationPercentage.toFixed(1)}%.`,
          timestamp: now,
        });
      }

      if (metrics.cpuTemperature !== null && metrics.cpuTemperature > 80) {
        list.push({
          id: 'high-temp',
          level: 'danger',
          title: 'Thermal Throttling Alert',
          message: `CPU temperature is ${formatTemperature(metrics.cpuTemperature, tempUnit)}. Raspberry Pi may throttle clock speed.`,
          timestamp: now,
        });
      }

      if (metrics.cpuTemperatureStatus === 'unavailable') {
        list.push({
          id: 'temp-unavailable',
          level: 'info',
          title: 'Sensor Status',
          message: 'Temperature sensor is unavailable on this hardware or environment.',
          timestamp: now,
        });
      }
    }

    return list.filter((a) => !dismissedAlertIds.has(a.id));
  }, [isOnline, metrics, dismissedAlertIds, tempUnit]);

  const dismissAlert = (id: string) => {
    setDismissedAlertIds((prev) => new Set(prev).add(id));
  };

  return (
    <MetricsContext.Provider
      value={{
        metrics,
        history,
        streamState,
        lastUpdated,
        alerts,
        dismissAlert,
        refreshMetrics,
        isLoading,
      }}
    >
      {children}
    </MetricsContext.Provider>
  );
};

export function useMetrics(): MetricsContextType {
  const ctx = useContext(MetricsContext);
  if (!ctx) {
    throw new Error('useMetrics must be used within MetricsProvider');
  }
  return ctx;
}
