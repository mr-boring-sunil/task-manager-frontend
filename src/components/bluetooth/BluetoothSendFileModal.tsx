/**
 * Bluetooth Send File Modal
 * Rendered via React Portal to document.body so it is never trapped by card-base backdrop-blur stacking contexts.
 * Raspberry Pi Task Manager — Dashboard
 */

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Upload, FolderOpen, Send, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { BluetoothDevice, BluetoothFileTransferResult } from '../../types/bluetooth';
import { useBluetooth } from '../../context/BluetoothContext';

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

interface BluetoothSendFileModalProps {
  device: BluetoothDevice;
  onClose: () => void;
}

export const BluetoothSendFileModal: React.FC<BluetoothSendFileModalProps> = ({
  device,
  onClose,
}) => {
  const { sendFile, sendPiFile } = useBluetooth();

  const [mode, setMode] = useState<'upload' | 'piPath'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [piPath, setPiPath] = useState('');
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

  const handleFileChange = (file: File | null) => {
    setResult(null);
    if (file && file.size > MAX_FILE_BYTES) {
      setSelectedFile(null);
      setResult({
        success: false,
        mac: device.mac,
        error: 'File exceeds the 25 MB maximum size limit.',
      });
      return;
    }
    setSelectedFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setResult(null);

    try {
      const res =
        mode === 'upload' && selectedFile
          ? await sendFile(device.mac, selectedFile)
          : await sendPiFile(device.mac, piPath.trim());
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

  const canSubmit =
    !sending &&
    ((mode === 'upload' && selectedFile !== null) ||
      (mode === 'piPath' && piPath.trim().length > 0));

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
          {/* Source Mode Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950/60 border border-slate-800">
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                setMode('upload');
                setResult(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition ${
                mode === 'upload'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>From This Device</span>
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                setMode('piPath');
                setResult(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition ${
                mode === 'piPath'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>From Raspberry Pi</span>
            </button>
          </div>

          {mode === 'upload' ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                Choose File (max 25 MB)
              </label>
              <input
                type="file"
                disabled={sending}
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-medium file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700 cursor-pointer disabled:opacity-50"
              />
              {selectedFile && (
                <p className="text-[11px] font-mono text-slate-400">
                  {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                File Path on Raspberry Pi
              </label>
              <input
                type="text"
                disabled={sending}
                value={piPath}
                onChange={(e) => setPiPath(e.target.value)}
                placeholder="/home/task-manager/document.pdf"
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
              />
            </div>
          )}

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
              <span>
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
