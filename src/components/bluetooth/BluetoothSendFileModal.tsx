/**
 * Bluetooth Send File Modal
 * Transfers a file stored on the Raspberry Pi to a paired Bluetooth device via OBEX Object Push.
 * Rendered via React Portal to document.body.
 * Raspberry Pi Task Manager — Dashboard
 */

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, FolderOpen, Send, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { BluetoothDevice, BluetoothFileTransferResult } from '../../types/bluetooth';
import { useBluetooth } from '../../context/BluetoothContext';

interface BluetoothSendFileModalProps {
  device: BluetoothDevice;
  onClose: () => void;
}

export const BluetoothSendFileModal: React.FC<BluetoothSendFileModalProps> = ({
  device,
  onClose,
}) => {
  const { sendFile } = useBluetooth();

  const [filePath, setFilePath] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<BluetoothFileTransferResult | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sending, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPath = filePath.trim();
    if (!cleanPath) return;

    setSending(true);
    setResult(null);

    try {
      const res = await sendFile(device.mac, cleanPath);
      setResult(res);
    } catch (err: any) {
      setResult({
        success: false,
        mac: device.mac,
        error: err.message || 'Bluetooth file transfer failed',
      });
    } finally {
      setSending(false);
    }
  };

  const canSubmit = !sending && filePath.trim().length > 0;

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={() => {
        if (!sending) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="min-w-0 pr-2">
            <h3 className="text-sm font-semibold text-slate-100">Send File via Bluetooth</h3>
            <p className="text-[11px] font-mono text-slate-400 truncate">
              Target: {device.name} ({device.mac})
            </p>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition disabled:opacity-40"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">
              File Path on Raspberry Pi
            </label>
            <div className="relative">
              <input
                type="text"
                disabled={sending}
                value={filePath}
                onChange={(e) => {
                  setFilePath(e.target.value);
                  setResult(null);
                }}
                placeholder="/home/task-manager/document.pdf"
                className="w-full pl-9 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                autoFocus
              />
              <FolderOpen className="w-4 h-4 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            </div>
            <p className="text-[10px] text-slate-500 font-mono">
              Enter the full absolute path of the file on the Raspberry Pi to transfer.
            </p>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-950/40 border border-slate-800 text-[11px] text-slate-400 space-y-1">
            <p className="font-semibold text-slate-300">Tips for receiving files:</p>
            <ul className="list-disc list-inside space-y-0.5 text-slate-400 text-[10px]">
              <li><strong className="text-slate-300">Windows PC:</strong> Right-click Bluetooth icon in taskbar &rarr; select <em>&ldquo;Receive a File&rdquo;</em> before clicking Send.</li>
              <li><strong className="text-slate-300">Android:</strong> Keep Bluetooth on, unlock screen, and accept the notification prompt.</li>
            </ul>
          </div>

          {/* Status Feedback */}
          {result && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                result.success
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {result.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              )}
              <span className="break-words">
                {result.success
                  ? `Successfully sent ${result.fileName || 'file'}!`
                  : result.error}
              </span>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={sending}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition disabled:opacity-40"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {sending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send File</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};
