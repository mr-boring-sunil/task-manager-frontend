/**
 * Bluetooth Send File Modal
 * Modern visual file browser for selecting and sending files stored on the Raspberry Pi
 * to a paired Bluetooth device via OBEX Object Push.
 *
 * Utilizes the centralized FileExplorer in 'picker' mode.
 * Rendered via React Portal to document.body at z-[9999].
 * Raspberry Pi Task Manager — Dashboard
 */

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  CheckCircle2,
  XCircle,
  Send,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import { BluetoothDevice, BluetoothFileTransferResult } from '../../types/bluetooth';
import { FileItem } from '../../types/storage';
import { useBluetooth } from '../../context/BluetoothContext';
import { formatBytes } from '../../utils/formatBytes';
import { FileExplorer } from '../explorer/FileExplorer';

interface BluetoothSendFileModalProps {
  device: BluetoothDevice;
  onClose: () => void;
}

export const BluetoothSendFileModal: React.FC<BluetoothSendFileModalProps> = ({
  device,
  onClose,
}) => {
  const { sendFile } = useBluetooth();

  // Selected file state
  const [selectedFile, setSelectedFile] = useState<FileItem | null>(null);

  // Manual path input mode (fallback toggle)
  const [showManual, setShowManual] = useState<boolean>(false);
  const [manualPath, setManualPath] = useState<string>('');

  // Transfer execution state
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<BluetoothFileTransferResult | null>(null);

  // Escape key closes modal if not currently sending
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sending, onClose]);

  // Form submit handler
  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const targetFilePath = showManual ? manualPath.trim() : selectedFile?.path;
    if (!targetFilePath || sending) return;

    setSending(true);
    setResult(null);

    try {
      const res = await sendFile(device.mac, targetFilePath);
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

  const effectivePath = showManual ? manualPath.trim() : selectedFile?.path;
  const canSend = !sending && Boolean(effectivePath);

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
      onClick={() => {
        if (!sending) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl shadow-black/80 overflow-hidden flex flex-col max-h-[90vh] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Modal Header ────────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-900/90 shrink-0">
          <div className="min-w-0 pr-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-100">Select File to Send</h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Bluetooth Transfer
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
              Target: <strong className="text-slate-200">{device.name}</strong>{' '}
              <span className="text-slate-500">({device.mac})</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowManual((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 hover:text-slate-200 transition px-2 py-1 rounded-lg bg-slate-800/80 border border-slate-700"
            >
              <SlidersHorizontal className="w-3 h-3 text-slate-400" />
              <span>{showManual ? 'Hide Direct Path' : 'Direct Path'}</span>
            </button>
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
        </div>

        {/* ── Optional Direct Manual Path Input ──────────────────────── */}
        {showManual && (
          <div className="px-5 py-3 bg-slate-950/60 border-b border-slate-800/80 space-y-1 animate-in fade-in duration-150 shrink-0">
            <label className="block text-[11px] font-medium text-slate-300">
              Direct File Path (Optional Manual Override)
            </label>
            <input
              type="text"
              value={manualPath}
              onChange={(e) => {
                setManualPath(e.target.value);
                setResult(null);
              }}
              placeholder="/home/task-manager/document.pdf"
              className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}

        {/* ── Centralized File Explorer (Picker Mode) ────────────────── */}
        <div className="flex-1 overflow-hidden min-h-[320px] max-h-[55vh] flex flex-col">
          <FileExplorer
            mode="picker"
            compact={true}
            allowDelete={false}
            allowZip={false}
            selectedFile={selectedFile}
            onSelectFile={(file) => {
              setSelectedFile(file);
              if (file) {
                setManualPath(file.path);
              }
              setResult(null);
            }}
            disabled={sending}
            className="border-0 rounded-none bg-transparent flex-1 shadow-none"
          />
        </div>

        {/* ── Status Feedback Banner ─────────────────────────────────── */}
        {result && (
          <div
            className={`px-5 py-2.5 border-t text-xs flex items-start gap-2 shrink-0 ${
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
                ? `Successfully sent ${result.fileName || 'file'} (${formatBytes(result.bytesTransferred || 0)})!`
                : result.error}
            </span>
          </div>
        )}

        {/* ── Footer / Selected File Action Bar ──────────────────────── */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          {/* Selected file preview */}
          <div className="min-w-0">
            {selectedFile ? (
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-100 truncate">
                    Ready to send: <span className="text-indigo-300 font-mono">{selectedFile.name}</span>
                  </p>
                  <p className="text-[10px] font-mono text-slate-400 truncate">
                    {formatBytes(selectedFile.size)} · {selectedFile.path}
                  </p>
                </div>
              </div>
            ) : showManual && manualPath.trim() ? (
              <div className="text-xs font-mono text-slate-300 truncate">
                Manual path: <span className="text-indigo-300">{manualPath.trim()}</span>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">
                Select a file above to send. (Folders cannot be sent over Bluetooth)
              </p>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              disabled={sending}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSend}
              onClick={handleSend}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition shadow-lg shadow-indigo-950/40 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {sending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Sending to {device.name}...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send File</span>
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
