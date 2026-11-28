/**
 * Bluetooth Scan Progress Component
 * Animated scan indicator with countdown and found device counter.
 * Raspberry Pi Task Manager — Dashboard
 */

import React, { useEffect, useState } from 'react';
import { Radar } from 'lucide-react';

interface BluetoothScanProgressProps {
  durationSec: number;
  devicesFound: number;
  onComplete?: () => void;
}

export const BluetoothScanProgress: React.FC<BluetoothScanProgressProps> = ({
  durationSec,
  devicesFound,
  onComplete,
}) => {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setElapsed((prev) => {
        if (prev >= durationSec) {
          clearInterval(interval);
          onComplete?.();
          return prev;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [durationSec, onComplete]);

  const pct = Math.min(100, Math.round((elapsed / durationSec) * 100));
  const remaining = Math.max(0, durationSec - elapsed);

  return (
    <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
      {/* Animated radar icon */}
      <div className="flex items-center gap-3">
        <div className="relative flex items-center justify-center w-10 h-10">
          <div className="absolute inset-0 rounded-full bg-indigo-500/10 animate-ping" />
          <div className="relative z-10 p-2 rounded-full bg-indigo-500/20 border border-indigo-500/30 text-indigo-400">
            <Radar className="w-5 h-5" />
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-100">Scanning for Bluetooth devices...</p>
          <p className="text-xs font-mono text-slate-400">
            {remaining > 0 ? `${remaining}s remaining` : 'Finishing scan...'}
            {devicesFound > 0 && (
              <span className="ml-2 text-indigo-400 font-semibold">{devicesFound} found</span>
            )}
          </p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-indigo-500 to-sky-400 rounded-full transition-all duration-1000 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
