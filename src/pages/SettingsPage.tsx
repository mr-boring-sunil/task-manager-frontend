import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Server,
  User,
  ShieldCheck,
  Palette,
  Clock,
  Thermometer,
  Shield,
  Layers,
  RotateCcw,
  CheckCircle2,
  Info,
  LogOut,
  ArrowLeftRight,
} from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer';
import { useBackend } from '../context/BackendContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { formatDate } from '../utils/formatDate';

// Local storage preference keys
const REFRESH_RATE_KEY = 'rpi_taskmgr_refresh_rate';
const TEMP_UNIT_KEY = 'rpi_taskmgr_temp_unit';
const TABLE_DENSITY_KEY = 'rpi_taskmgr_table_density';
const CONFIRM_TERMINATE_KEY = 'rpi_taskmgr_confirm_terminate';
const HIDE_KERNEL_THREADS_KEY = 'rpi_taskmgr_hide_kernel_threads';
const DEFAULT_SORT_KEY = 'rpi_taskmgr_default_sort';

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    baseUrl,
    isOnline,
    health,
    lastConnected,
    historyWindowSeconds,
    setHistoryWindowSeconds,
  } = useBackend();

  const { user, logout, clearDevice } = useAuth();
  const { theme, setTheme } = useTheme();

  // Local preferences state
  const [refreshRate, setRefreshRate] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(REFRESH_RATE_KEY);
      if (saved) return parseInt(saved, 10);
    }
    return 1000; // 1 second
  });

  const [tempUnit, setTempUnit] = useState<'celsius' | 'fahrenheit'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(TEMP_UNIT_KEY);
      if (saved === 'fahrenheit' || saved === 'celsius') return saved;
    }
    return 'celsius';
  });

  const [tableDensity, setTableDensity] = useState<'standard' | 'compact'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(TABLE_DENSITY_KEY);
      if (saved === 'compact' || saved === 'standard') return saved;
    }
    return 'standard';
  });

  const [confirmTerminate, setConfirmTerminate] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(CONFIRM_TERMINATE_KEY);
      if (saved !== null) return saved === 'true';
    }
    return true; // Default to safe confirmation
  });

  const [hideKernelThreads, setHideKernelThreads] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(HIDE_KERNEL_THREADS_KEY);
      if (saved !== null) return saved === 'true';
    }
    return false;
  });

  const [defaultSort, setDefaultSort] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(DEFAULT_SORT_KEY);
      if (saved) return saved;
    }
    return 'cpu';
  });

  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackMessage(msg);
    setTimeout(() => setFeedbackMessage(null), 3000);
  };

  const updatePreference = (key: string, value: string, successMsg?: string) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(key, value);
    }
    if (successMsg) {
      showFeedback(successMsg);
    }
  };

  const handleRefreshRateChange = (rate: number) => {
    setRefreshRate(rate);
    updatePreference(REFRESH_RATE_KEY, String(rate), `Telemetry stream rate set to ${rate}ms.`);
  };

  const handleTempUnitChange = (unit: 'celsius' | 'fahrenheit') => {
    setTempUnit(unit);
    updatePreference(
      TEMP_UNIT_KEY,
      unit,
      `Temperature display unit updated to °${unit === 'celsius' ? 'C' : 'F'}.`
    );
  };

  const handleTableDensityChange = (density: 'standard' | 'compact') => {
    setTableDensity(density);
    updatePreference(TABLE_DENSITY_KEY, density, `Process table density set to ${density}.`);
  };

  const handleConfirmTerminateToggle = () => {
    const nextVal = !confirmTerminate;
    setConfirmTerminate(nextVal);
    updatePreference(
      CONFIRM_TERMINATE_KEY,
      String(nextVal),
      nextVal
        ? 'Process termination confirmation enabled (recommended).'
        : 'Process termination confirmation disabled.'
    );
  };

  const handleHideKernelThreadsToggle = () => {
    const nextVal = !hideKernelThreads;
    setHideKernelThreads(nextVal);
    updatePreference(
      HIDE_KERNEL_THREADS_KEY,
      String(nextVal),
      nextVal
        ? 'Linux kernel threads will be hidden from the process list.'
        : 'All processes including kernel threads are shown.'
    );
  };

  const handleDefaultSortChange = (sort: string) => {
    setDefaultSort(sort);
    updatePreference(DEFAULT_SORT_KEY, sort, `Default process sort column set to ${sort.toUpperCase()}.`);
  };

  const handleResetDefaults = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(REFRESH_RATE_KEY);
      localStorage.removeItem(TEMP_UNIT_KEY);
      localStorage.removeItem(TABLE_DENSITY_KEY);
      localStorage.removeItem(CONFIRM_TERMINATE_KEY);
      localStorage.removeItem(HIDE_KERNEL_THREADS_KEY);
      localStorage.removeItem(DEFAULT_SORT_KEY);
    }
    setHistoryWindowSeconds(60);
    setTheme('dark');
    setRefreshRate(1000);
    setTempUnit('celsius');
    setTableDensity('standard');
    setConfirmTerminate(true);
    setHideKernelThreads(false);
    setDefaultSort('cpu');
    showFeedback('All dashboard preferences restored to factory defaults.');
  };

  const handleSwitchDevice = () => {
    clearDevice();
    navigate('/discover');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <PageContainer
      title="Dashboard Settings"
      subtitle="Customize interface appearance, telemetry streaming, and process management preferences"
    >
      <div className="space-y-6">
        {feedbackMessage && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{feedbackMessage}</span>
          </div>
        )}

        {/* SECTION 1: Connected Raspberry Pi Node & Session Overview */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {/* Active Device Card */}
          <div className="card-base p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 shrink-0">
                    <Server className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-100">Host Connection</h3>
                    <p className="text-xs text-slate-400">Active Raspberry Pi Node</p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono border shrink-0 ${
                    isOnline
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                  }`}
                >
                  {isOnline ? 'Connected' : 'Offline'}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-850/80 border border-slate-800 space-y-2 text-xs font-mono">
                <div className="flex justify-between items-center h-6">
                  <span className="text-slate-500 text-[11px]">Server Address:</span>
                  <span className="text-slate-200 font-semibold truncate max-w-[200px]" title={baseUrl}>
                    {baseUrl}
                  </span>
                </div>
                <div className="flex justify-between items-center h-6">
                  <span className="text-slate-500 text-[11px]">Engine Status:</span>
                  <span className="text-slate-300">{health?.status || 'Operational'}</span>
                </div>
                <div className="flex justify-between items-center h-6">
                  <span className="text-slate-500 text-[11px]">Last Sync:</span>
                  <span className="text-slate-400">
                    {lastConnected ? formatDate(lastConnected.toISOString()) : 'Active session'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSwitchDevice}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition mt-auto"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400" />
              <span>Switch or Discover Other SBC</span>
            </button>
          </div>

          {/* User Session Card */}
          <div className="card-base p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 shrink-0">
                    <User className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-100">User Account</h3>
                    <p className="text-xs text-slate-400">Authenticated Session</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono border bg-amber-500/10 text-amber-300 border-amber-500/30 capitalize shrink-0">
                  {user?.role || 'User'}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-850/80 border border-slate-800 space-y-2 text-xs font-mono">
                <div className="flex justify-between items-center h-6">
                  <span className="text-slate-500 text-[11px]">Username:</span>
                  <span className="text-slate-200 font-semibold">{user?.username || 'admin'}</span>
                </div>
                <div className="flex justify-between items-center h-6">
                  <span className="text-slate-500 text-[11px]">Permissions:</span>
                  <span className="text-emerald-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{user?.role === 'admin' ? 'Full Access (Admin)' : 'Read-Only (Viewer)'}</span>
                  </span>
                </div>
                <div className="flex justify-between items-center h-6">
                  <span className="text-slate-500 text-[11px]">Auth Method:</span>
                  <span className="text-slate-400">Secure Session Cookie</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-medium text-rose-300 transition mt-auto"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-400" />
              <span>Sign Out of Dashboard</span>
            </button>
          </div>
        </div>

        {/* SECTION 2: Interface & Theme Preferences */}
        <div className="card-base p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-100">Interface Appearance</h3>
              <p className="text-xs text-slate-400">
                Adjust visual theme and layout density for your display environment
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">Color Theme</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: 'dark' as const, label: 'Dark Mode', desc: 'Engineered for low light & OLED' },
                  { id: 'light' as const, label: 'Light Mode', desc: 'High-contrast daylight theme' },
                  { id: 'system' as const, label: 'System Theme', desc: 'Syncs with operating system' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTheme(t.id);
                      showFeedback(`Theme changed to ${t.label}.`);
                    }}
                    className={`p-3 rounded-xl border text-left transition flex flex-col justify-between ${
                      theme === t.id
                        ? 'border-rose-500 bg-rose-500/10 text-white shadow-sm'
                        : 'border-slate-800 bg-slate-850/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-semibold">{t.label}</div>
                    <div className="text-[10px] text-slate-500 mt-1">{t.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Process Table Density
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleTableDensityChange('standard')}
                  className={`p-3 rounded-xl border text-left transition flex items-center justify-between ${
                    tableDensity === 'standard'
                      ? 'border-rose-500 bg-rose-500/10 text-white shadow-sm'
                      : 'border-slate-800 bg-slate-850/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold">Standard Spacing</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Spacious touch-friendly padding</div>
                  </div>
                  <Layers className={`w-4 h-4 shrink-0 ${tableDensity === 'standard' ? 'text-rose-400' : 'text-slate-500'}`} />
                </button>

                <button
                  type="button"
                  onClick={() => handleTableDensityChange('compact')}
                  className={`p-3 rounded-xl border text-left transition flex items-center justify-between ${
                    tableDensity === 'compact'
                      ? 'border-rose-500 bg-rose-500/10 text-white shadow-sm'
                      : 'border-slate-800 bg-slate-850/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold">Compact View</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">High information density (shows more rows)</div>
                  </div>
                  <Layers className={`w-4 h-4 shrink-0 ${tableDensity === 'compact' ? 'text-rose-400' : 'text-slate-500'}`} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 3: Monitoring & Telemetry Preferences */}
        <div className="card-base p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-100">Monitoring &amp; Telemetry</h3>
              <p className="text-xs text-slate-400">
                Configure real-time charting duration, polling cadence, and display units
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Chart History Window */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Chart Rolling History Window
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { sec: 30, label: '30 Seconds' },
                  { sec: 60, label: '60 Seconds (Default)' },
                  { sec: 120, label: '2 Minutes' },
                  { sec: 300, label: '5 Minutes' },
                ].map((w) => (
                  <button
                    key={w.sec}
                    type="button"
                    onClick={() => {
                      setHistoryWindowSeconds(w.sec);
                      showFeedback(`Chart history window set to ${w.label}.`);
                    }}
                    className={`p-2.5 rounded-xl border text-center transition font-mono text-xs ${
                      historyWindowSeconds === w.sec
                        ? 'border-rose-500 bg-rose-500/10 text-rose-300 font-bold'
                        : 'border-slate-800 bg-slate-850 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Stream Update Interval */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Telemetry Stream Cadence
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { rate: 500, label: 'Fast (500 ms)', desc: 'High responsiveness' },
                  { rate: 1000, label: 'Standard (1.0 s)', desc: 'Balanced SBC profile' },
                  { rate: 2000, label: 'Relaxed (2.0 s)', desc: 'Minimal CPU usage' },
                ].map((r) => (
                  <button
                    key={r.rate}
                    type="button"
                    onClick={() => handleRefreshRateChange(r.rate)}
                    className={`p-3 rounded-xl border text-left transition flex flex-col justify-between ${
                      refreshRate === r.rate
                        ? 'border-rose-500 bg-rose-500/10 text-rose-300 font-semibold'
                        : 'border-slate-800 bg-slate-850 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-mono">{r.label}</div>
                    <div className="text-[10px] text-slate-500 mt-1">{r.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Temperature Unit */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Temperature Unit
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleTempUnitChange('celsius')}
                  className={`p-3 rounded-xl border text-left transition flex items-center justify-between ${
                    tempUnit === 'celsius'
                      ? 'border-rose-500 bg-rose-500/10 text-white shadow-sm'
                      : 'border-slate-800 bg-slate-850/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold">Celsius (°C)</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Standard metric SI thermal unit</div>
                  </div>
                  <Thermometer className={`w-4 h-4 shrink-0 ${tempUnit === 'celsius' ? 'text-rose-400' : 'text-slate-500'}`} />
                </button>

                <button
                  type="button"
                  onClick={() => handleTempUnitChange('fahrenheit')}
                  className={`p-3 rounded-xl border text-left transition flex items-center justify-between ${
                    tempUnit === 'fahrenheit'
                      ? 'border-rose-500 bg-rose-500/10 text-white shadow-sm'
                      : 'border-slate-800 bg-slate-850/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold">Fahrenheit (°F)</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Imperial thermal scale</div>
                  </div>
                  <Thermometer className={`w-4 h-4 shrink-0 ${tempUnit === 'fahrenheit' ? 'text-rose-400' : 'text-slate-500'}`} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 4: Process Management Safeguards */}
        <div className="card-base p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-100">Process Safeguards &amp; Filtering</h3>
              <p className="text-xs text-slate-400">
                Operational guardrails and filtering rules for system process management
              </p>
            </div>
          </div>

          <div className="space-y-3.5">
            {/* Safety Confirmation Dialog Toggle */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-850/80 border border-slate-800 gap-4">
              <div className="min-w-0">
                <h4 className="text-xs font-semibold text-slate-200">
                  Confirm Process Termination
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Display confirmation dialog before delivering SIGTERM or SIGKILL signals
                </p>
              </div>
              <button
                type="button"
                onClick={handleConfirmTerminateToggle}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  confirmTerminate ? 'bg-rose-600' : 'bg-slate-700'
                }`}
                aria-label="Toggle process termination confirmation"
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    confirmTerminate ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Hide Kernel Threads Toggle */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-850/80 border border-slate-800 gap-4">
              <div className="min-w-0">
                <h4 className="text-xs font-semibold text-slate-200">
                  Filter Out Linux Kernel Threads
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Hide bracketed background worker threads (e.g. kthreadd, kworker) to unclutter user processes
                </p>
              </div>
              <button
                type="button"
                onClick={handleHideKernelThreadsToggle}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  hideKernelThreads ? 'bg-rose-600' : 'bg-slate-700'
                }`}
                aria-label="Toggle kernel threads filtering"
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    hideKernelThreads ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Default Process Sort Column */}
            <div className="p-3.5 rounded-xl bg-slate-850/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="min-w-0">
                <h4 className="text-xs font-semibold text-slate-200">Default Sort Metric</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Initial ordering applied when navigating to the process table
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                {[
                  { id: 'cpu', label: 'CPU %' },
                  { id: 'memory', label: 'Memory' },
                  { id: 'pid', label: 'PID' },
                  { id: 'name', label: 'Name' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleDefaultSortChange(s.id)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono transition text-center min-w-[64px] ${
                      defaultSort === s.id
                        ? 'border-rose-500 bg-rose-500/10 text-rose-300 font-bold shadow-sm'
                        : 'border-slate-700 bg-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 5: System Information & Reset */}
        <div className="card-base p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-slate-500/10 border border-slate-500/20 text-slate-400 shrink-0">
                <Info className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-100">System Information</h3>
                <p className="text-xs text-slate-400">Application build and storage persistence</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetDefaults}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono text-slate-300 hover:text-white transition shrink-0"
              title="Reset all preferences to defaults"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
              <span>Reset Defaults</span>
            </button>
          </div>

          <div className="p-4 rounded-xl bg-slate-850/80 border border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-mono">
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Dashboard Version</span>
              <span className="text-slate-200 font-bold">1.0.0 (Release)</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Hardware Target</span>
              <span className="text-slate-200">Raspberry Pi OS (Linux)</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Client Preferences</span>
              <span className="text-slate-300">Saved in Local Storage</span>
            </div>
          </div>
        </div>
      </div>
    </PageContainer>
  );
};
