/**
 * Bluetooth Scan Progress Component
 * Clean OS-style scanning indicator (no manual duration timer).
 * Raspberry Pi Task Manager — Dashboard
 */

import React from 'react';
import { Radar } from 'lucide-react';

interface BluetoothScanProgressProps {
  devicesFound: number;
}

export const BluetoothScanProgress: React.FC<BluetoothScanProgressProps> = ({
  devicesFound,
}) => {
  return (
    <div className="p-4 rounded-xl bg-slate-900/90 border border-indigo-500/30 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="relative flex items-center justify-center w-9 h-9">
          <div className="absolute inset-0 rounded-full bg-indigo-500/20 animate-ping" />
          <div className="relative z-10 p-2 rounded-full bg-indigo-500/20 border border-indigo-500/30 text-indigo-400">
            <Radar className="w-4 h-4 animate-spin" />
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-100">
            Scanning for nearby Bluetooth devices...
          </p>
          <p className="text-xs font-mono text-slate-400">
            Make sure your target device is powered on and in pairing/discoverable mode.
          </p>
        </div>
      </div>

      {devicesFound > 0 && (
        <span className="px-2.5 py-1 rounded-full text-xs font-mono font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shrink-0">
          {devicesFound} known
        </span>
      )}
    </div>
  );
};
