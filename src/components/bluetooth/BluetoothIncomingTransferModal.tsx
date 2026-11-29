/**
 * Bluetooth Incoming Transfer Modal
 * Real-time pop-up prompting user to Accept or Reject incoming Bluetooth OBEX file transfers onto the Raspberry Pi.
 * Rendered via React Portal to document.body at z-[9999].
 * Raspberry Pi Task Manager — Dashboard
 */

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, CheckCircle2, XCircle, Loader2, Smartphone, HardDrive } from 'lucide-react';
import { IncomingBluetoothTransfer } from '../../types/bluetooth';
import { useBluetooth } from '../../context/BluetoothContext';
import { formatBytes } from '../../utils/formatBytes';

export const BluetoothIncomingTransferModal: React.FC = () => {
  const { pendingTransfers, acceptTransfer, rejectTransfer } = useBluetooth();
  const [actingId, setActingId] = useState<string | null>(null);

  if (pendingTransfers.length === 0) return null;

  // Process the top transfer in queue
  const current: IncomingBluetoothTransfer = pendingTransfers[0];

  const handleAccept = async () => {
    setActingId(current.id);
    try {
      await acceptTransfer(current.id);
    } finally {
      setActingId(null);
    }
  };

  const handleReject = async () => {
    setActingId(current.id);
    try {
      await rejectTransfer(current.id);
    } finally {
      setActingId(null);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-indigo-500/40 shadow-2xl shadow-indigo-950/60 overflow-hidden my-auto">
        {/* Header with animated indicator */}
        <div className="flex items-center gap-3 px-5 py-4 bg-indigo-500/10 border-b border-indigo-500/20">
          <div className="p-2.5 rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/40 animate-pulse">
            <FileDown className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <span>Incoming Bluetooth File</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Action Required
              </span>
            </h3>
            <p className="text-[11px] text-slate-400">
              A nearby Bluetooth device is requesting to send a file to this Raspberry Pi
            </p>
          </div>
        </div>

        {/* Transfer Details Card */}
        <div className="p-5 space-y-4">
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
            {/* Sender Device */}
            <div className="flex items-center gap-2.5 text-xs">
              <Smartphone className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-mono text-slate-500 block">From Device</span>
                <span className="text-slate-200 font-semibold truncate block">
                  {current.deviceName || 'Bluetooth Device'}
                </span>
                <span className="text-[10px] font-mono text-slate-500">{current.deviceMac}</span>
              </div>
            </div>

            <div className="border-t border-slate-800/80 pt-2.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 min-w-0">
                <HardDrive className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-mono text-slate-500 block">File Name</span>
                  <span className="text-xs font-mono font-medium text-slate-200 truncate block">
                    {current.name}
                  </span>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[10px] uppercase font-mono text-slate-500 block">Size</span>
                <span className="text-xs font-mono font-semibold text-slate-300">
                  {current.size > 0 ? formatBytes(current.size) : 'Unknown'}
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 text-center leading-relaxed">
            Do you want to <strong className="text-emerald-400">Accept</strong> and save this file to the Raspberry Pi inbox, or <strong className="text-rose-400">Reject</strong> the incoming transfer?
          </p>

          {/* Accept / Reject Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              disabled={actingId !== null}
              onClick={handleReject}
              className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 text-xs font-medium transition disabled:opacity-50"
            >
              {actingId === current.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <XCircle className="w-3.5 h-3.5" />
              )}
              <span>Reject</span>
            </button>

            <button
              type="button"
              disabled={actingId !== null}
              onClick={handleAccept}
              className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition shadow-lg shadow-emerald-950/40 disabled:opacity-50"
            >
              {actingId === current.id ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Accepting...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Accept File</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};
