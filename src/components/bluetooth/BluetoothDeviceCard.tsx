/**
 * Bluetooth Device Card
 * Displays a single Bluetooth device with status badges and contextual action buttons.
 * Raspberry Pi Task Manager — Dashboard
 */

import React, { useState } from 'react';
import {
  Bluetooth,
  BluetoothConnected,
  BluetoothOff,
  Link,
  Unlink,
  ShieldCheck,
  Trash2,
  Send,
  Signal,
  Loader2,
  CheckCircle2,
  XCircle,
  X,
} from 'lucide-react';
import { BluetoothDevice, BluetoothActionResult } from '../../types/bluetooth';
import { useBluetooth } from '../../context/BluetoothContext';
import { useAuth } from '../../context/AuthContext';
import { BluetoothSendFileModal } from './BluetoothSendFileModal';

interface BluetoothDeviceCardProps {
  device: BluetoothDevice;
}

function RssiBar({ rssi }: { rssi?: number }) {
  if (rssi === undefined) return null;
  // rssi is typically -30 (excellent) to -100 (poor)
  const clamped = Math.max(-100, Math.min(-30, rssi));
  const pct = Math.round(((clamped + 100) / 70) * 100);
  const color =
    pct > 66 ? 'bg-emerald-400' : pct > 33 ? 'bg-amber-400' : 'bg-rose-400';

  return (
    <div className="flex items-center gap-1.5" title={`RSSI: ${rssi} dBm`}>
      <Signal className="w-3 h-3 text-slate-500" />
      <div className="flex gap-0.5 items-end h-3">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={`w-1 rounded-sm ${i * 25 <= pct ? color : 'bg-slate-700'}`}
            style={{ height: `${i * 3}px` }}
          />
        ))}
      </div>
      <span className="text-[10px] font-mono text-slate-500">{rssi} dBm</span>
    </div>
  );
}

export const BluetoothDeviceCard: React.FC<BluetoothDeviceCardProps> = ({ device }) => {
  const { connectDevice, disconnectDevice, pairDevice, unpairDevice, trustDevice, actionState } =
    useBluetooth();
  const { hasPermission } = useAuth();

  const [lastResult, setLastResult] = useState<BluetoothActionResult | null>(null);
  const [showSendModal, setShowSendModal] = useState(false);

  const canConnect = hasPermission('bluetooth.connect');
  const canPair = hasPermission('bluetooth.pair');

  const isActing =
    actionState?.mac === device.mac && actionState.loading;

  const act = async (fn: () => Promise<BluetoothActionResult>) => {
    setLastResult(null);
    const res = await fn();
    setLastResult(res);
    if (res.success) {
      setTimeout(() => setLastResult(null), 6000);
    }
  };

  // Icon based on device state
  const DeviceIcon = device.connected
    ? BluetoothConnected
    : device.paired
    ? Bluetooth
    : BluetoothOff;

  const iconColor = device.connected
    ? 'text-sky-400'
    : device.paired
    ? 'text-indigo-400'
    : 'text-slate-500';

  const iconBg = device.connected
    ? 'bg-sky-500/10 border-sky-500/20'
    : device.paired
    ? 'bg-indigo-500/10 border-indigo-500/20'
    : 'bg-slate-800 border-slate-700';

  return (
    <div className="card-base p-4 space-y-3 hover:border-slate-700 transition">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-xl border ${iconBg} ${iconColor} shrink-0`}>
            <DeviceIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-100 truncate">{device.name}</p>
            <p className="text-[11px] font-mono text-slate-500">{device.mac}</p>
          </div>
        </div>

        {/* Status Badges */}
        <div className="flex flex-wrap gap-1 justify-end shrink-0">
          {device.connected && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20">
              Connected
            </span>
          )}
          {device.paired && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              Paired
            </span>
          )}
          {device.trusted && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Trusted
            </span>
          )}
          {!device.paired && !device.connected && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-slate-700 text-slate-400 border border-slate-700">
              Nearby
            </span>
          )}
        </div>
      </div>

      {/* RSSI */}
      <RssiBar rssi={device.rssi} />

      {/* Device class / icon */}
      {(device.icon || device.class) && (
        <p className="text-[11px] font-mono text-slate-500">
          {device.icon ?? device.class}
        </p>
      )}

      {/* Result feedback */}
      {lastResult && (
        <div
          className={`flex items-center justify-between gap-1.5 text-[11px] font-mono px-2 py-1 rounded-lg border ${
            lastResult.success
              ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
              : 'text-rose-400 bg-rose-500/10 border-rose-500/20'
          }`}
        >
          <div className="flex items-start gap-1.5 min-w-0">
            {lastResult.success ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            )}
            <span className="break-words">{lastResult.message ?? lastResult.error ?? 'Success'}</span>
          </div>
          <button
            type="button"
            onClick={() => setLastResult(null)}
            className="text-slate-400 hover:text-slate-200 shrink-0"
            aria-label="Dismiss message"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-800">
        {/* Connect / Disconnect */}
        {canConnect && (
          <>
            {device.connected ? (
              <ActionButton
                label="Disconnect"
                icon={<Unlink className="w-3 h-3" />}
                loading={isActing && actionState?.action === 'disconnect'}
                disabled={!!actionState}
                variant="rose"
                onClick={() => act(() => disconnectDevice(device.mac))}
              />
            ) : device.paired ? (
              <ActionButton
                label="Connect"
                icon={<Link className="w-3 h-3" />}
                loading={isActing && actionState?.action === 'connect'}
                disabled={!!actionState}
                variant="sky"
                onClick={() => act(() => connectDevice(device.mac))}
              />
            ) : null}
          </>
        )}

        {/* Pair / Unpair */}
        {canPair && (
          <>
            {device.paired ? (
              <ActionButton
                label="Unpair"
                icon={<Trash2 className="w-3 h-3" />}
                loading={isActing && actionState?.action === 'unpair'}
                disabled={!!actionState}
                variant="slate"
                onClick={() => act(() => unpairDevice(device.mac))}
              />
            ) : (
              <ActionButton
                label="Pair"
                icon={<Bluetooth className="w-3 h-3" />}
                loading={isActing && actionState?.action === 'pair'}
                disabled={!!actionState}
                variant="indigo"
                onClick={() => act(() => pairDevice(device.mac))}
              />
            )}

            {/* Trust — only relevant for paired but not yet trusted */}
            {device.paired && !device.trusted && (
              <ActionButton
                label="Trust"
                icon={<ShieldCheck className="w-3 h-3" />}
                loading={isActing && actionState?.action === 'trust'}
                disabled={!!actionState}
                variant="emerald"
                onClick={() => act(() => trustDevice(device.mac))}
              />
            )}
          </>
        )}

        {/* Send File (OBEX) — available on paired or connected devices */}
        {canConnect && (device.paired || device.connected) && (
          <ActionButton
            label="Send File"
            icon={<Send className="w-3 h-3" />}
            loading={false}
            disabled={!!actionState}
            variant="indigo"
            onClick={() => setShowSendModal(true)}
          />
        )}

        {/* No actions available */}
        {!canConnect && !canPair && (
          <span className="text-[10px] font-mono text-slate-600 italic">Read-only access</span>
        )}
      </div>

      {showSendModal && (
        <BluetoothSendFileModal
          device={device}
          onClose={() => setShowSendModal(false)}
        />
      )}
    </div>
  );
};

// ─── Reusable action button ───────────────────────────────────────────────────

interface ActionButtonProps {
  label: string;
  icon: React.ReactNode;
  loading: boolean;
  disabled: boolean;
  variant: 'sky' | 'rose' | 'indigo' | 'slate' | 'emerald';
  onClick: () => void;
}

const VARIANT_STYLES: Record<string, string> = {
  sky: 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border-sky-500/20 hover:border-sky-500/40',
  rose: 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border-rose-500/20 hover:border-rose-500/40',
  indigo:
    'bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border-indigo-500/20 hover:border-indigo-500/40',
  emerald:
    'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/20 hover:border-emerald-500/40',
  slate: 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700',
};

const ActionButton: React.FC<ActionButtonProps> = ({
  label,
  icon,
  loading,
  disabled,
  variant,
  onClick,
}) => (
  <button
    onClick={onClick}
    disabled={disabled || loading}
    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-mono font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${VARIANT_STYLES[variant]}`}
  >
    {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : icon}
    <span>{loading ? '...' : label}</span>
  </button>
);
