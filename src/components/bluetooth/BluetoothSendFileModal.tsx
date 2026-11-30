/**
 * Bluetooth Send File Modal
 * Modern visual file browser for selecting and sending files stored on the Raspberry Pi
 * to a paired Bluetooth device via OBEX Object Push.
 *
 * Utilizes the centralized FileExplorer in 'picker' mode with multi-select support.
 * Transmissions are handed off to the non-blocking background queue and tracked by
 * the floating BluetoothTransferWidget, so the user is never trapped in the modal.
 *
 * Rendered via React Portal to document.body at z-[9999].
 * Raspberry Pi Task Manager — Dashboard
 */

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Send,
  SlidersHorizontal,
  CheckCircle2,
  Files,
} from 'lucide-react';
import { BluetoothDevice } from '../../types/bluetooth';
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
  const { queueTransfer, queueMultipleTransfers } = useBluetooth();

  // Multi-select files state
  const [selectedFiles, setSelectedFiles] = useState<FileItem[]>([]);

  // Manual path input mode (fallback toggle)
  const [showManual, setShowManual] = useState<boolean>(false);
  const [manualPath, setManualPath] = useState<string>('');

  // Escape key closes modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Form submit handler: Enqueues file(s) and immediately closes modal
  const handleSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (showManual && manualPath.trim()) {
      const p = manualPath.trim();
      const name = p.split(/[/\\]/).pop() || 'file';
      queueTransfer(device, { path: p, name, size: 0 });
      onClose();
      return;
    }

    if (selectedFiles.length > 0) {
      queueMultipleTransfers(device, selectedFiles);
      onClose();
    }
  };

  const hasFiles = selectedFiles.length > 0 || (showManual && Boolean(manualPath.trim()));
  const totalBytes = selectedFiles.reduce((acc, f) => acc + (f.size || 0), 0);

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl shadow-black/80 overflow-hidden flex flex-col max-h-[90vh] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Modal Header ────────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-900/90 shrink-0">
          <div className="min-w-0 pr-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-100">Send Files via Bluetooth</h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Background Queue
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
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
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
              onChange={(e) => setManualPath(e.target.value)}
              placeholder="/home/task-manager/document.pdf"
              className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}

        {/* ── Centralized File Explorer (Picker Mode + Multi-Select) ──── */}
        <div className="flex-1 overflow-hidden min-h-[320px] max-h-[55vh] flex flex-col">
          <FileExplorer
            mode="picker"
            multiSelect={true}
            compact={true}
            allowDelete={false}
            allowZip={false}
            selectedFiles={selectedFiles}
            onSelectFiles={(files) => setSelectedFiles(files)}
            className="border-0 rounded-none bg-transparent flex-1 shadow-none"
          />
        </div>

        {/* ── Footer / Selected Files Action Bar ──────────────────────── */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          {/* Selected files preview */}
          <div className="min-w-0">
            {selectedFiles.length > 0 ? (
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-100 truncate">
                    {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} selected{' '}
                    <span className="text-indigo-300 font-mono">({formatBytes(totalBytes)})</span>
                  </p>
                  <p className="text-[10px] font-mono text-slate-400 truncate">
                    Will be sent in the background · You can continue working freely
                  </p>
                </div>
              </div>
            ) : showManual && manualPath.trim() ? (
              <div className="text-xs font-mono text-slate-300 truncate">
                Manual path: <span className="text-indigo-300">{manualPath.trim()}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-slate-500 text-xs">
                <Files className="w-4 h-4 shrink-0 text-slate-600" />
                <span>Select one or more files above to queue for sending.</span>
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!hasFiles}
              onClick={handleSend}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition shadow-lg shadow-indigo-950/40 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {selectedFiles.length > 1
                  ? `Send ${selectedFiles.length} Files`
                  : 'Send File'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};
