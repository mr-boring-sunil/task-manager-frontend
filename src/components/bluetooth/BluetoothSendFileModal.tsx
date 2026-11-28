/**
 * Bluetooth Send File Modal
 * Allows sending a local file (uploaded from browser) or a file on the Raspberry Pi
 * to a paired/connected Bluetooth device via OBEX Object Push.
 * Raspberry Pi Task Manager — Dashboard
 */

import React, { useState } from 'react';
import { X, Upload, FolderOpen, Send, Loader2, CheckCircle2, XCircle } from 'lucide-react';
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
  const { sendFile, sendPiFile } = useBluetooth();

  const [mode, setMode] = useState<'upload' | 'piPath'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [piPath, setPiPath] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<BluetoothFileTransferResult | null>(null);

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Send File via Bluetooth</h3>
            <p className="text-[11px] font-mono text-slate-400">
              Target: {device.name} ({device.mac})
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Source Mode Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-850 border border-slate-800">
            <button
              type="button"
              onClick={() => setMode('upload')}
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
              onClick={() => setMode('piPath')}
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
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-medium file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700 cursor-pointer"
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
                value={piPath}
                onChange={(e) => setPiPath(e.target.value)}
                placeholder="/home/task-manager/document.pdf"
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed">
            The target device must support Bluetooth File Transfer (OBEX Object Push) and accept the
            incoming file prompt when it appears.
          </p>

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
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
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
};
