/**
 * Bluetooth Page
 * Full Bluetooth device management: adapter state, scan, connect, pair, trust.
 * Raspberry Pi Task Manager — Dashboard
 */

import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  BluetoothOff,
  RefreshCw,
  ScanLine,
  CheckCircle2,
  AlertTriangle,
  WifiOff,
  Info,
} from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer';
import { LoadingState } from '../components/common/LoadingState';
import { BluetoothDeviceCard } from '../components/bluetooth/BluetoothDeviceCard';
import { BluetoothScanProgress } from '../components/bluetooth/BluetoothScanProgress';
import { useBluetooth } from '../context/BluetoothContext';
import { useAuth } from '../context/AuthContext';

// Scan duration options in seconds
const SCAN_DURATIONS = [5, 10, 20] as const;

export const BluetoothPage: React.FC = () => {
  const {
    adapter,
    devices,
    pairedDevices,
    scanStatus,
    scanError,
    adapterLoading,
    adapterError,
    fetchAdapterState,
    fetchDevices,
    fetchPairedDevices,
    startScan,
  } = useBluetooth();

  const { hasPermission } = useAuth();
  const canRead = hasPermission('bluetooth.read');

  const [scanDuration, setScanDuration] = useState<number>(10);
  const [initLoaded, setInitLoaded] = useState(false);

  // Initial data fetch on mount
  useEffect(() => {
    const init = async () => {
      await Promise.all([fetchAdapterState(), fetchDevices(), fetchPairedDevices()]);
      setInitLoaded(true);
    };
    init();
  }, [fetchAdapterState, fetchDevices, fetchPairedDevices]);

  const handleScan = () => {
    if (scanStatus === 'scanning') return;
    startScan(scanDuration);
  };

  const handleRefreshDevices = async () => {
    await Promise.all([fetchDevices(), fetchPairedDevices()]);
  };

  // ── Loading / Error states ────────────────────────────────────────────────
  if (!initLoaded && adapterLoading) {
    return <LoadingState message="Querying Bluetooth adapter..." />;
  }

  // Non-available on this host (non-Linux)
  if (adapterError && adapterError.includes('not available')) {
    return (
      <PageContainer
        title="Bluetooth Management"
        subtitle="Search for and connect to nearby Bluetooth devices"
      >
        <div className="flex flex-col items-center justify-center py-20 space-y-4">
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
            <WifiOff className="w-10 h-10" />
          </div>
          <h2 className="text-base font-semibold text-slate-200">Bluetooth Not Available</h2>
          <p className="text-sm text-slate-400 text-center max-w-md">
            Bluetooth adapter or <code className="text-amber-400">bluetoothctl</code> was not found
            on this host. Ensure the Raspberry Pi is running BlueZ:{' '}
            <code className="text-slate-300">sudo apt install bluez</code>
          </p>
        </div>
      </PageContainer>
    );
  }

  // ── Adapter OFF banner ────────────────────────────────────────────────────
  const adapterOff = adapter && !adapter.powered;

  // ── Merged device list (all known, with paired info merged in) ────────────
  const pairedMacs = new Set(pairedDevices.map((d) => d.mac));
  const allDevices = devices.map((d) =>
    pairedMacs.has(d.mac) ? { ...d, paired: true } : d
  );
  // Add paired devices not in the main list
  pairedDevices.forEach((pd) => {
    if (!allDevices.find((d) => d.mac === pd.mac)) {
      allDevices.push(pd);
    }
  });

  const connectedDevices = allDevices.filter((d) => d.connected);
  const pairedNotConnected = allDevices.filter((d) => d.paired && !d.connected);
  const nearbyDevices = allDevices.filter((d) => !d.paired && !d.connected);

  return (
    <PageContainer
      title="Bluetooth Management"
      subtitle="Search for and connect to nearby Bluetooth devices"
      actions={
        <button
          onClick={handleRefreshDevices}
          disabled={adapterLoading || scanStatus === 'scanning'}
          className="px-3 py-1.5 rounded-xl text-xs font-mono bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition flex items-center gap-1.5 disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${adapterLoading ? 'animate-spin text-rose-400' : ''}`}
          />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="space-y-6">

        {/* ── Adapter Status Card ────────────────────────────────────────── */}
        <div className="card-base p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Left: Adapter Info */}
            <div className="flex items-center gap-3">
              <div
                className={`p-3 rounded-xl border ${
                  adapter?.powered
                    ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400'
                    : 'bg-slate-800 border-slate-700 text-slate-500'
                }`}
              >
                {adapter?.powered ? (
                  <Bluetooth className="w-5 h-5" />
                ) : (
                  <BluetoothOff className="w-5 h-5" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-100">
                    {adapter?.name ?? 'Bluetooth Adapter'}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${
                      adapter?.powered
                        ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                        : 'bg-slate-800 text-slate-500 border-slate-700'
                    }`}
                  >
                    {adapter?.powered ? 'Powered On' : 'Powered Off'}
                  </span>
                  {adapter?.discoverable && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20">
                      Discoverable
                    </span>
                  )}
                </div>
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  {adapter?.address ?? 'Loading...'}
                </p>
              </div>
            </div>

            {/* Right: Stats */}
            <div className="flex items-center gap-6 text-xs font-mono text-slate-400">
              <div className="text-center">
                <div className="text-lg font-bold text-sky-400">{connectedDevices.length}</div>
                <div className="text-[10px] text-slate-500">Connected</div>
              </div>
              <div className="text-center">
                <div className="text-lg font-bold text-indigo-400">{pairedDevices.length}</div>
                <div className="text-[10px] text-slate-500">Paired</div>
              </div>
              <div className="text-center">
                <div className="text-lg font-bold text-slate-300">{allDevices.length}</div>
                <div className="text-[10px] text-slate-500">Known</div>
              </div>
            </div>
          </div>

          {/* Adapter Off warning */}
          {adapterOff && (
            <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2 text-xs text-amber-300">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Bluetooth adapter is powered off. Enable it on the Raspberry Pi with:{' '}
                <code className="text-amber-200">sudo rfkill unblock bluetooth</code>
              </span>
            </div>
          )}

          {/* Adapter error (non-fatal) */}
          {adapterError && !adapterError.includes('not available') && (
            <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-start gap-2 text-xs text-rose-300">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{adapterError}</span>
            </div>
          )}
        </div>

        {/* ── Scan Panel ─────────────────────────────────────────────────── */}
        {canRead && (
          <div className="card-base p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ScanLine className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-semibold text-slate-200">Device Scan</h3>
              </div>

              {scanStatus === 'done' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Scan complete
                </span>
              )}
              {scanStatus === 'error' && (
                <span className="text-[11px] font-mono text-rose-400">{scanError}</span>
              )}
            </div>

            {/* Scan Progress (while scanning) */}
            {scanStatus === 'scanning' && (
              <BluetoothScanProgress
                durationSec={scanDuration}
                devicesFound={nearbyDevices.length}
              />
            )}

            {/* Scan controls */}
            {scanStatus !== 'scanning' && (
              <div className="flex flex-wrap items-center gap-3">
                {/* Duration picker */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-800 border border-slate-700">
                  {SCAN_DURATIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => setScanDuration(s)}
                      className={`px-3 py-1 rounded-lg text-xs font-mono transition ${
                        scanDuration === s
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {s}s
                    </button>
                  ))}
                </div>

                <button
                  onClick={handleScan}
                  disabled={!adapter?.powered}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition shadow-lg shadow-indigo-950/30 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ScanLine className="w-4 h-4" />
                  <span>Scan Now</span>
                </button>

                <p className="text-[11px] text-slate-500 font-mono">
                  Scans for {scanDuration}s. Device must be discoverable.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ── Connected Devices ─────────────────────────────────────────── */}
        {connectedDevices.length > 0 && (
          <section className="space-y-3">
            <h4 className="text-xs font-mono uppercase text-slate-500 tracking-widest px-1">
              Connected ({connectedDevices.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {connectedDevices.map((d) => (
                <BluetoothDeviceCard key={d.mac} device={d} />
              ))}
            </div>
          </section>
        )}

        {/* ── Paired Devices ────────────────────────────────────────────── */}
        {pairedNotConnected.length > 0 && (
          <section className="space-y-3">
            <h4 className="text-xs font-mono uppercase text-slate-500 tracking-widest px-1">
              Paired ({pairedNotConnected.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {pairedNotConnected.map((d) => (
                <BluetoothDeviceCard key={d.mac} device={d} />
              ))}
            </div>
          </section>
        )}

        {/* ── Nearby / Discovered Devices ───────────────────────────────── */}
        {nearbyDevices.length > 0 && (
          <section className="space-y-3">
            <h4 className="text-xs font-mono uppercase text-slate-500 tracking-widest px-1">
              Nearby / Discovered ({nearbyDevices.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {nearbyDevices.map((d) => (
                <BluetoothDeviceCard key={d.mac} device={d} />
              ))}
            </div>
          </section>
        )}

        {/* ── Empty State ───────────────────────────────────────────────── */}
        {allDevices.length === 0 && scanStatus !== 'scanning' && (
          <div className="flex flex-col items-center justify-center py-16 space-y-4 text-center">
            <div className="p-4 rounded-2xl bg-slate-800 border border-slate-700 text-slate-500">
              <Bluetooth className="w-10 h-10" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-300">No devices found yet</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Click <strong className="text-slate-300">Scan Now</strong> to search for nearby
                Bluetooth devices, or ensure previously paired devices are powered on.
              </p>
            </div>
          </div>
        )}

        {/* ── RBAC Notice for Viewer ────────────────────────────────────── */}
        {!hasPermission('bluetooth.connect') && (
          <div className="p-3 rounded-xl bg-slate-800 border border-slate-700 flex items-start gap-2 text-xs text-slate-400">
            <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <span>
              Your account has <strong>read-only</strong> access to Bluetooth. Connect and pair
              actions require <code className="text-slate-300">standard</code> or{' '}
              <code className="text-slate-300">admin</code> role.
            </span>
          </div>
        )}
      </div>
    </PageContainer>
  );
};
