import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiClient } from '../services/apiClient';
import { healthService, HealthResponse } from '../services/healthService';
import { streamManager } from '../services/streamService';
import { StreamStatus } from '../types/stream';
import { useAuth } from './AuthContext';
import {
  TemperatureUnit,
  TEMP_UNIT_KEY,
  getStoredTemperatureUnit,
} from '../utils/formatTemperature';

export interface SystemAlert {
  id: string;
  type: 'warning' | 'error' | 'info';
  title: string;
  message: string;
  timestamp: number;
}

interface BackendContextType {
  baseUrl: string;
  setBaseUrl: (url: string) => void;
  token: string | null;
  authType: 'apiKey' | 'bearer';
  setAuthCredentials: (token: string | null, authType?: 'apiKey' | 'bearer') => void;
  isOnline: boolean;
  isCheckingHealth: boolean;
  health: HealthResponse | null;
  streamStatus: StreamStatus | null;
  lastConnected: Date | null;
  lastError: string | null;
  checkConnection: () => Promise<boolean>;
  alerts: SystemAlert[];
  dismissAlert: (id: string) => void;
  historyWindowSeconds: number;
  setHistoryWindowSeconds: (seconds: number) => void;
  refreshRate: number;
  setRefreshRate: (ms: number) => void;
  resetRefreshRate: () => void;
  tempUnit: TemperatureUnit;
  setTempUnit: (unit: TemperatureUnit) => void;
  resetTempUnit: () => void;
}

const BackendContext = createContext<BackendContextType | undefined>(undefined);

const HISTORY_WINDOW_KEY = 'rpi_taskmgr_history_window';
const REFRESH_RATE_KEY = 'rpi_taskmgr_refresh_rate';

export const BackendProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [baseUrl, setBaseUrlState] = useState<string>(() => apiClient.getBaseUrl());
  const [token, setTokenState] = useState<string | null>(() => apiClient.getAuthCredentials().token);
  const [authType, setAuthTypeState] = useState<'apiKey' | 'bearer'>(() => apiClient.getAuthCredentials().authType);

  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [isCheckingHealth, setIsCheckingHealth] = useState<boolean>(true);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [streamStatus, setStreamStatus] = useState<StreamStatus | null>(null);
  const [lastConnected, setLastConnected] = useState<Date | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);

  const [historyWindowSeconds, setHistoryWindowState] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(HISTORY_WINDOW_KEY);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 10 && parsed <= 300) return parsed;
      }
    }
    return 60; // 60 seconds rolling window
  });

  const setHistoryWindowSeconds = (seconds: number) => {
    setHistoryWindowState(seconds);
    if (typeof window !== 'undefined') {
      localStorage.setItem(HISTORY_WINDOW_KEY, String(seconds));
    }
  };

  const [refreshRate, setRefreshRateState] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(REFRESH_RATE_KEY);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 200 && parsed <= 10000) return parsed;
      }
    }
    return 1000;
  });

  const setRefreshRate = (ms: number) => {
    setRefreshRateState(ms);
    if (typeof window !== 'undefined') {
      localStorage.setItem(REFRESH_RATE_KEY, String(ms));
    }
  };

  const resetRefreshRate = () => {
    setRefreshRateState(1000);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(REFRESH_RATE_KEY);
    }
  };

  const [tempUnit, setTempUnitState] = useState<TemperatureUnit>(() => getStoredTemperatureUnit());

  const setTempUnit = (unit: TemperatureUnit) => {
    setTempUnitState(unit);
    if (typeof window !== 'undefined') {
      localStorage.setItem(TEMP_UNIT_KEY, unit);
    }
  };

  const resetTempUnit = () => {
    setTempUnitState('celsius');
    if (typeof window !== 'undefined') {
      localStorage.removeItem(TEMP_UNIT_KEY);
    }
  };

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === TEMP_UNIT_KEY) {
        setTempUnitState(getStoredTemperatureUnit());
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const setBaseUrl = (url: string) => {
    apiClient.setBaseUrl(url);
    setBaseUrlState(apiClient.getBaseUrl());
    streamManager.reconnectAll();
    checkConnection();
  };

  const setAuthCredentials = (newToken: string | null, newAuthType: 'apiKey' | 'bearer' = 'apiKey') => {
    apiClient.setAuthCredentials(newToken, newAuthType);
    setTokenState(newToken);
    setAuthTypeState(newAuthType);
  };

  const dismissAlert = (id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const checkConnection = useCallback(async (): Promise<boolean> => {
    setIsCheckingHealth(true);
    try {
      const healthData = await healthService.checkHealth();
      setIsOnline(true);
      setHealth(healthData);
      setLastConnected(new Date());
      setLastError(null);

      // Retrieve stream stats only when authenticated
      if (isAuthenticated) {
        try {
          const streams = await healthService.getStreamStatus();
          setStreamStatus(streams);
        } catch {
          // Stream status is non-fatal
        }
      } else {
        setStreamStatus(null);
      }

      setIsCheckingHealth(false);
      return true;
    } catch (err: any) {
      setIsOnline(false);
      setLastError(err.message || 'Connection failed');
      setIsCheckingHealth(false);
      return false;
    }
  }, [isAuthenticated]);

  // Periodic health check every 15 seconds
  useEffect(() => {
    checkConnection();
    const interval = setInterval(() => {
      checkConnection();
    }, 15000);

    return () => clearInterval(interval);
  }, [checkConnection]);

  return (
    <BackendContext.Provider
      value={{
        baseUrl,
        setBaseUrl,
        token,
        authType,
        setAuthCredentials,
        isOnline,
        isCheckingHealth,
        health,
        streamStatus,
        lastConnected,
        lastError,
        checkConnection,
        alerts,
        dismissAlert,
        historyWindowSeconds,
        setHistoryWindowSeconds,
        refreshRate,
        setRefreshRate,
        resetRefreshRate,
        tempUnit,
        setTempUnit,
        resetTempUnit,
      }}
    >
      {children}
    </BackendContext.Provider>
  );
};

export function useBackend(): BackendContextType {
  const ctx = useContext(BackendContext);
  if (!ctx) {
    throw new Error('useBackend must be used within BackendProvider');
  }
  return ctx;
}

/**
 * Safe temperature unit selector that reacts to BackendContext when mounted inside it,
 * and falls back to localStorage for isolated component rendering/tests.
 */
export function useTemperatureUnit(): TemperatureUnit {
  const ctx = useContext(BackendContext);
  return ctx ? ctx.tempUnit : getStoredTemperatureUnit();
}
