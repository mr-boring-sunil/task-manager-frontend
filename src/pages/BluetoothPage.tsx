/**
 * Bluetooth Page
 * Full Bluetooth device management: adapter state, OS-style scan, pairing, connect, and OBEX file transfer.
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
  Eye,
  EyeOff,
  FileDown,
  HelpCircle,
} from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer';
import { LoadingState } from '../components/common/LoadingState';
import { BluetoothDeviceCard } from '../components/bluetooth/BluetoothDeviceCard';
import { BluetoothScanProgress } from '../components/bluetooth/BluetoothScanProgress';
import { BluetoothGuide } from '../components/bluetooth/BluetoothGuide';
import { BluetoothIncomingTransferModal } from '../components/bluetooth/BluetoothIncomingTransferModal';
import { useBluetooth } from '../context/BluetoothContext';
import { useAuth } from '../context/AuthContext';
import { formatBytes } from '../utils/formatBytes';

export const BluetoothPage: React.FC = () => {
  const {
    adapter,
    devices,
    pairedDevices,
    receivedFiles,
    autoAccept,
    scanStatus,
    scanError,
    adapterLoading,
    adapterError,
    fetchAdapterState,
    fetchDevices,
    fetchPairedDevices,
    fetchReceivedFiles,
    startScan,
    setDiscoverable,
    setAutoAccept,
  } = useBluetooth();

  const { hasPermission } = useAuth();
  const canRead = hasPermission('bluetooth.read');
  const canConnect = hasPermission('bluetooth.connect');

  const [initLoaded, setInitLoaded] = useState(false);
  const [togglingDiscoverable, setTogglingDiscoverable] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const init = async () => {
      await Promise.all([
        fetchAdapterState(),
        fetchDevices(),
        fetchPairedDevices(),
        fetchReceivedFiles(),
      ]);
      setInitLoaded(true);
    };
    init();
  }, [fetchAdapterState, fetchDevices, fetchPairedDevices, fetchReceivedFiles]);

  const handleScan = () => {
    if (scanStatus === 'scanning') return;
    startScan();
  };

  const handleRefreshDevices = async () => {
    await Promise.all([
      fetchAdapterState(),
      fetchDevices(),
      fetchPairedDevices(),
      fetchReceivedFiles(),
    ]);
  };

  const handleToggleDiscoverable = async () => {
    if (!adapter || togglingDiscoverable) return;
    setTogglingDiscoverable(true);
    try {
      await setDiscoverable(!adapter.discoverable);
    } finally {
      setTogglingDiscoverable(false);
    }
  };

  if (!initLoaded && adapterLoading) {
    return <LoadingState message="Querying Bluetooth adapter..." />;
  }

  if (adapterError && adapterError.includes('not available')) {
    return (
      <PageContainer
        title="Bluetooth Management"
        subtitle="Search for, pair, and transfer files with nearby Bluetooth devices"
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

  const adapterOff = adapter && !adapter.powered;

  // Merge paired status and freshest enrichment into known device list
  const pairedMap = new Map(pairedDevices.map((d) => [d.mac, d]));
  const allDevices = devices.map((d) => {
    const p = pairedMap.get(d.mac);
    return p ? { ...d, ...p, paired: true } : d;
  });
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
      subtitle="Search for, pair, connect, and transfer files with nearby Bluetooth devices"
      actions={
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowGuide((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-mono border transition flex items-center gap-1.5 ${
              showGuide
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Guide</span>
          </button>
          {!showGuide && (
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
          )}
        </div>
      }
    >
      {showGuide ? (
        <BluetoothGuide onClose={() => setShowGuide(false)} />
      ) : (
      <div className="space-y-6">
        {/* ── Adapter Status Card ────────────────────────────────────────── */}
        <div className="card-base p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
                <div className="flex flex-wrap items-center gap-2">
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
                      Visible to Nearby Devices
                    </span>
                  )}
                </div>
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  {adapter?.address ?? 'Loading...'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {canConnect && adapter?.powered && (
                <button
                  onClick={handleToggleDiscoverable}
                  disabled={togglingDiscoverable}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono transition disabled:opacity-50 ${
                    adapter.discoverable
                      ? 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border-sky-500/30'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                  }`}
                >
                  {adapter.discoverable ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Hide Pi</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Make Pi Discoverable</span>
                    </>
                  )}
                </button>
              )}

              {canConnect && (
                <button
                  onClick={() => setAutoAccept(!autoAccept)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono transition ${
                    autoAccept
                      ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-400 border-slate-700'
                  }`}
                  title="When ON, incoming files are accepted automatically. When OFF, a confirmation pop-up is shown."
                >
                  <span className={`w-2 h-2 rounded-full ${autoAccept ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                  <span>Auto-Accept: {autoAccept ? 'ON' : 'OFF'}</span>
                </button>
              )}

              <div className="flex items-center gap-5 text-xs font-mono text-slate-400">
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
          </div>

          {adapterOff && (
            <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2 text-xs text-amber-300">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Bluetooth adapter is powered off. Enable it on the Raspberry Pi with:{' '}
                <code className="text-amber-200">sudo rfkill unblock bluetooth</code>
              </span>
            </div>
          )}

          {adapterError && !adapterError.includes('not available') && (
            <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-start gap-2 text-xs text-rose-300">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{adapterError}</span>
            </div>
          )}
        </div>

        {/* ── Scan Panel (OS-style, no manual timer) ─────────────────────── */}
        {canRead && (
          <div className="card-base p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ScanLine className="w-4 h-4 text-indigo-400" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-200">Nearby Devices</h3>
                  <p className="text-[11px] text-slate-400">
                    Scan automatically searches for nearby discoverable Bluetooth devices
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {scanStatus === 'done' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Scan complete
                  </span>
                )}
                {scanStatus === 'error' && (
                  <span className="text-[11px] font-mono text-rose-400">{scanError}</span>
                )}

                <button
                  onClick={handleScan}
                  disabled={!adapter?.powered || scanStatus === 'scanning'}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition shadow-lg shadow-indigo-950/30 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ScanLine
                    className={`w-4 h-4 ${scanStatus === 'scanning' ? 'animate-pulse' : ''}`}
                  />
                  <span>
                    {scanStatus === 'scanning' ? 'Scanning...' : 'Scan for Devices'}
                  </span>
                </button>
              </div>
            </div>

            {scanStatus === 'scanning' && (
              <BluetoothScanProgress devicesFound={allDevices.length} />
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
          <div className="flex flex-col items-center justify-center py-14 space-y-4 text-center">
            <div className="p-4 rounded-2xl bg-slate-800 border border-slate-700 text-slate-500">
              <Bluetooth className="w-10 h-10" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-300">No devices found yet</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Click <strong className="text-slate-300">Scan for Devices</strong> to search for
                nearby Bluetooth devices, or power on previously paired devices.
              </p>
            </div>
          </div>
        )}

        {/* ── Received Files (Pi Inbox) ─────────────────────────────────── */}
        <section className="card-base p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileDown className="w-4 h-4 text-emerald-400" />
              <div>
                <h3 className="text-sm font-semibold text-slate-200">
                  Received Files on Raspberry Pi
                </h3>
                <p className="text-[11px] text-slate-400">
                  Files received via Bluetooth OBEX are saved to the Pi&apos;s Downloads folder
                </p>
              </div>
            </div>
          </div>

          {receivedFiles.length === 0 ? (
            <p className="text-xs font-mono text-slate-500 py-2">
              No files found in Downloads / Bluetooth inbox.
            </p>
          ) : (
            <div className="divide-y divide-slate-800">
              {receivedFiles.map((f) => (
                <div
                  key={f.path}
                  className="py-2 flex items-center justify-between gap-4 text-xs font-mono"
                >
                  <div className="min-w-0">
                    <p className="text-slate-200 truncate">{f.name}</p>
                    <p className="text-[10px] text-slate-500 truncate">{f.path}</p>
                  </div>
                  <span className="text-slate-400 shrink-0">{formatBytes(f.size)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── RBAC Notice for Viewer ────────────────────────────────────── */}
        {!canConnect && (
          <div className="p-3 rounded-xl bg-slate-800 border border-slate-700 flex items-start gap-2 text-xs text-slate-400">
            <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <span>
              Your account has <strong>read-only</strong> access to Bluetooth. Connect, pair, and
              file transfer actions require <code className="text-slate-300">standard</code> or{' '}
              <code className="text-slate-300">admin</code> role.
            </span>
          </div>
        )}
      </div>
      )}
      <BluetoothIncomingTransferModal />
    </PageContainer>
  );
};
